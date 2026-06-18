import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import nodemailer from "nodemailer";
import dotenv from "dotenv";

// Load environment variables
dotenv.config();

// Lazy instance helper for Google Gen AI
let aiClient: GoogleGenAI | null = null;
function getGenAI(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("A chave GEMINI_API_KEY não foi configurada nas variáveis de ambiente.");
    }
    aiClient = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Body parsers with larger limit to allow base64 photos
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  // Endpoint 1: Healthcheck
  app.get("/api/health", (req, res) => {
    res.json({
      status: "ok",
      geminiConfigured: !!process.env.GEMINI_API_KEY,
      message: "Serviço ativo e operacional",
    });
  });

  // Endpoint 2: Analisar imagem com Gemini IA (OCR, Narrativa, Assistente)
  app.post("/api/gemini/analyze", async (req, res) => {
    try {
      const { image, mode } = req.body;
      if (!image) {
        return res.status(400).json({ error: "Nenhuma imagem em base64 foi enviada." });
      }

      // Detect and strip the standard data URI prefix if present
      let base64Data = image;
      let mimeType = "image/jpeg";
      
      const parts = image.split(";base64,");
      if (parts.length === 2) {
        mimeType = parts[0].replace("data:", "");
        base64Data = parts[1];
      }

      const ai = getGenAI();

      let prompt = "Analise esta imagem.";
      if (mode === "ocr") {
        prompt = "Transcreva de forma precisa todo o texto escrito ou digitado nesta imagem. Se houver assinaturas, números ou tabelas, transcreva-os de forma organizada. Retorne apenas a transcrição direta e nenhuma conversa adicional.";
      } else if (mode === "narrator") {
        prompt = "Descreva detalhadamente o que está acontecendo nesta imagem. Identifique os objetos, o cenário, o humor geral, as cores predominantes e quaisquer elementos importantes. Escreva em português brasileiro de maneira clara e envolvente.";
      } else if (mode === "email-writer") {
        prompt = "Escreva uma mensagem de e-mail profissional e bem redigida baseada nas informações visíveis nesta imagem (pode ser um recibo, documento, fatura, anotação ou situação). Inclua uma sugestão de assunto do e-mail no topo no formato 'Assunto: [Assunto do E-mail]'. Em seguida, insira o corpo do e-mail de forma polida e estruturada.";
      }

      const imagePart = {
        inlineData: {
          mimeType,
          data: base64Data,
        },
      };

      const textPart = {
        text: prompt,
      };

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: { parts: [imagePart, textPart] },
      });

      const generatedText = response.text || "Não foi possível extrair nenhum resultado do modelo.";
      res.json({ result: generatedText });
    } catch (error: any) {
      console.error("Erro na API do Gemini:", error);
      res.status(500).json({ error: error.message || "Erro desconhecido ao chamar a IA do Gemini." });
    }
  });

  // Endpoint 3: Enviar E-mail (Via nodemailer)
  app.post("/api/send-email", async (req, res) => {
    try {
      const { to, subject, body, image } = req.body;

      if (!to || !subject || !body) {
        return res.status(400).json({ error: "Destinatário, assunto e corpo são obrigatórios." });
      }

      // Check server-side configured secret environment variables
      const envUser = process.env.SMTP_USER;
      const envPass = process.env.SMTP_PASS;
      const envHost = process.env.SMTP_HOST || "smtp.gmail.com";
      const envPort = parseInt(process.env.SMTP_PORT || "465") || 465;

      // Check if SMTP is not configured or still has placeholder values
      if (
        !envUser || 
        !envPass || 
        envUser === "" || 
        envUser === "seu-email@gmail.com" || 
        envPass === "sua-senha-de-aplicativo"
      ) {
        console.log("Credenciais SMTP ausentes ou padrão. Executando simulação amigável...");
        return res.json({
          simulated: true,
          message: "Modo Simulacão Ativo! Como você ainda não definiu os Secrets de SMTP (variáveis SMTP_USER e SMTP_PASS) nas configurações do Google AI Studio, o aplicativo realizou uma simulação bem-sucedida do fluxo de envio. Quando você definir as suas credenciais reais, o envio será real!",
        });
      }

      const transporter = nodemailer.createTransport({
        host: envHost,
        port: envPort,
        secure: envPort === 465,
        auth: {
          user: envUser,
          pass: envPass,
        },
      });

      // Process base64 attachment if available
      const attachments = [];
      if (image) {
        let base64Content = image;
        let filename = "foto-capturada.jpg";
        
        // Handle standard prefix splitting
        if (image.startsWith("data:")) {
          const parts = image.split(";base64,");
          if (parts.length === 2) {
            const header = parts[0];
            base64Content = parts[1];
            // Infer file extension extension
            if (header.includes("png")) filename = "foto-capturada.png";
            else if (header.includes("gif")) filename = "foto-capturada.gif";
            else if (header.includes("webp")) filename = "foto-capturada.webp";
          }
        }

        attachments.push({
          filename,
          content: base64Content,
          encoding: "base64",
        });
      }

      const mailOptions = {
        from: envUser,
        to,
        subject,
        text: body,
        html: `
          <div style="font-family: sans-serif; padding: 20px; color: #1f2937; max-width: 600px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 8px;">
            <div style="text-align: center; border-bottom: 2px solid #3b82f6; padding-bottom: 15px; margin-bottom: 20px;">
              <h1 style="color: #1e3a8a; margin: 0; font-size: 24px;">Imagem de E-mail Capturada</h1>
              <p style="margin: 5px 0 0; color: #6b7280; font-size: 14px;">Inovador aplicativo de Foto para E-mail</p>
            </div>
            <div style="line-height: 1.6; font-size: 16px;">
              ${body.replace(/\n/g, "<br>")}
            </div>
            ${attachments.length > 0 ? `
              <div style="margin-top: 30px; padding: 15px; background-color: #f3f4f6; border-radius: 6px; text-align: center;">
                <p style="margin: 0; font-weight: 500; font-size: 14px; color: #4b5563;">📎 A foto capturada foi anexada a este e-mail.</p>
              </div>
            ` : ""}
            <div style="margin-top: 40px; text-align: center; font-size: 12px; color: #9ca3af; border-top: 1px solid #e5e7eb; padding-top: 15px;">
              <p style="margin: 3px 0;">Este e-mail foi gerado e enviado de forma automatizada e segura pelo seu servidor.</p>
              <p style="margin: 3px 0; font-weight: bold;">Foto para E-mail © 2026 - AI Studio Build</p>
            </div>
          </div>
        `,
        attachments,
      };

      const info = await transporter.sendMail(mailOptions);
      console.log("E-mail enviado com sucesso:", info.messageId);
      
      res.json({
        success: true,
        message: `E-mail enviado de verdade por ${envUser} com sucesso!`,
        messageId: info.messageId,
      });
    } catch (error: any) {
      console.error("Erro ao enviar e-mail com nodemailer:", error);
      res.status(500).json({ error: error.message || "Falha nas credenciais SMTP ou erro de servidor no e-mail." });
    }
  });

  // Handle Vite middleware asset serving in dev, and static folder compilation in prod
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Servidor Foto para E-mail] Ativo na rede http://0.0.0.0:${PORT}`);
  });
}

startServer();
