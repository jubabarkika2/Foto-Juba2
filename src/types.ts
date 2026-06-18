export interface SmtpConfig {
  host: string;
  port: string | number;
  user: string;
  pass: string;
}

export type AnalysisMode = "ocr" | "narrator" | "email-writer";

export interface PhotoCapture {
  id: string;
  base64Data: string;
  timestamp: string;
}

export interface EmailHistoryItem {
  id: string;
  to: string;
  subject: string;
  timestamp: string;
  success: boolean;
}
