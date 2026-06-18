import React, { useState, useRef, useEffect } from "react";
import { Camera, CameraOff, RefreshCw, Grid, ShieldAlert, Sparkles, Image as ImageIcon, Zap, Send, Video, Play, Square, Info } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { PhotoCapture } from "../types";

interface CameraViewProps {
  onPhotoCaptured: (photo: PhotoCapture) => void;
  onFileUpload: (base64: string) => void;
}

export default function CameraView({ onPhotoCaptured, onFileUpload }: CameraViewProps) {
  // Core camera states
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [permissionState, setPermissionState] = useState<"prompt" | "granted" | "denied">("prompt");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState<string>("");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [flashOn, setFlashOn] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const [isShutterActive, setIsShutterActive] = useState(false);

  // New precise layout states based on the screenshot
  const [activeMode, setActiveMode] = useState<"foto" | "video">("foto");
  const [zoomFactor, setZoomFactor] = useState<"0,5" | "1x" | "3x">("1x");
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recordingIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Sync the video element's srcObject with active media stream when stream becomes available
  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  // Clean streams on unmount and auto-start camera on mount
  useEffect(() => {
    const autoStart = async () => {
      try {
        const allDevices = await navigator.mediaDevices.enumerateDevices();
        const cameras = allDevices.filter(device => device.kind === "videoinput");
        setDevices(cameras);
        let defaultId = "";
        if (cameras.length > 0) {
          const backCam = cameras.find(c => c.label.toLowerCase().includes("back") || c.label.toLowerCase().includes("traseira") || c.label.toLowerCase().includes("environment"));
          defaultId = backCam ? backCam.deviceId : cameras[0].deviceId;
          setActiveDeviceId(defaultId);
        }
        await startCamera(defaultId);
      } catch (e) {
        await startCamera();
      }
    };

    autoStart();

    return () => {
      stopCamera();
      if (recordingIntervalRef.current) clearInterval(recordingIntervalRef.current);
    };
  }, []);

  const listCameras = async () => {
    try {
      const allDevices = await navigator.mediaDevices.enumerateDevices();
      const cameras = allDevices.filter(device => device.kind === "videoinput");
      setDevices(cameras);
      if (cameras.length > 0 && !activeDeviceId) {
        const backCam = cameras.find(c => c.label.toLowerCase().includes("back") || c.label.toLowerCase().includes("traseira") || c.label.toLowerCase().includes("environment"));
        setActiveDeviceId(backCam ? backCam.deviceId : cameras[0].deviceId);
      }
    } catch (err) {
      console.warn("Não foi possível listar as câmeras", err);
    }
  };

  const startCamera = async (deviceId: string = "") => {
    stopCamera();
    setCameraError(null);
    setUploadedPreview(null); // Clear uploaded simulate view if they turn on active feed
    try {
      const constraints: MediaStreamConstraints = {
        video: deviceId ? { deviceId: { exact: deviceId } } : { facingMode: "environment" },
        audio: false
      };

      const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
      setStream(mediaStream);
      setPermissionState("granted");
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
      await listCameras();
    } catch (err: any) {
      console.error("Erro ao iniciar a câmera:", err);
      setPermissionState("denied");
      setCameraError(
        "Acesso físico à câmera negado ou indisponível. Você pode enviar uma foto usando o botão de upload abaixo para simular."
      );
    }
  };

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
  };

  const toggleCamera = async () => {
    if (devices.length < 2) return;
    const currentIndex = devices.findIndex(d => d.deviceId === activeDeviceId);
    const nextIndex = (currentIndex + 1) % devices.length;
    const nextDevice = devices[nextIndex];
    setActiveDeviceId(nextDevice.deviceId);
    await startCamera(nextDevice.deviceId);
  };

  // Convert digital zoom factor to a CSS scale class
  const getZoomClass = () => {
    switch (zoomFactor) {
      case "0,5": return "scale-[0.80] duration-300 transition-transform origin-center";
      case "3x": return "scale-[1.80] duration-300 transition-transform origin-center";
      default: return "scale-100 duration-300 transition-transform origin-center";
    }
  };

  const handleCapture = () => {
    // Flash overlay animation
    setIsShutterActive(true);
    setTimeout(() => setIsShutterActive(false), 200);

    // If simulating from custom file upload:
    if (uploadedPreview && !stream) {
      const photo: PhotoCapture = {
        id: Math.random().toString(36).substring(2, 9),
        base64Data: uploadedPreview,
        timestamp: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) + " (Simulado)"
      };
      onPhotoCaptured(photo);
      return;
    }

    if (!videoRef.current || !stream) {
      // If nothing is active, auto fall back to file picker
      fileInputRef.current?.click();
      return;
    }

    try {
      const video = videoRef.current;
      const canvas = document.createElement("canvas");
      
      // Determine final crop sizes considering simulated digital zooms
      let targetWidth = video.videoWidth || 1280;
      let targetHeight = video.videoHeight || 720;
      
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext("2d");

      if (ctx) {
        // Draw the frame centered
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        // Apply visual zoom factors to the final canvas photo if requested
        if (zoomFactor === "0,5" || zoomFactor === "3x") {
          const tempCanvas = document.createElement("canvas");
          tempCanvas.width = canvas.width;
          tempCanvas.height = canvas.height;
          const tempCtx = tempCanvas.getContext("2d");
          if (tempCtx) {
            tempCtx.drawImage(canvas, 0, 0);
            ctx.fillStyle = "#000000";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            
            const scale = zoomFactor === "0,5" ? 0.85 : 1.8;
            const w = canvas.width * scale;
            const h = canvas.height * scale;
            const x = (canvas.width - w) / 2;
            const y = (canvas.height - h) / 2;
            
            ctx.drawImage(tempCanvas, x, y, w, h);
          }
        }

        const base64Data = canvas.toDataURL("image/jpeg", 0.9);
        const photo: PhotoCapture = {
          id: Math.random().toString(36).substring(2, 9),
          base64Data,
          timestamp: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
        };

        onPhotoCaptured(photo);
      }
    } catch (e) {
      console.error("Falha ao capturar imagem por canvas:", e);
    }
  };

  // Video recording simulation
  const handleToggleRecord = () => {
    if (!isRecording) {
      setIsRecording(true);
      setRecordingSeconds(0);
      recordingIntervalRef.current = setInterval(() => {
        setRecordingSeconds(prev => prev + 1);
      }, 1000);
    } else {
      setIsRecording(false);
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
        recordingIntervalRef.current = null;
      }
      // Capture a photo as the simulated recording outcome
      handleCapture();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") {
        setUploadedPreview(reader.result);
        onFileUpload(reader.result);
        
        // Auto capture it as active photo structure
        const photo: PhotoCapture = {
          id: Math.random().toString(36).substring(2, 9),
          base64Data: reader.result,
          timestamp: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) + " (Upload)"
        };
        onPhotoCaptured(photo);
      }
    };
    reader.readAsDataURL(file);
  };

  // Format record timer
  const formatTime = (totalSecs: number) => {
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <div id="camera-mockup-wrapper" className="bg-white rounded-2xl shadow-sm overflow-hidden flex flex-col p-2.5 sm:p-6 transition-all">
      
      {/* 1. COMPONENTE DA BARRA FIXA (ESTILO CABEÇALHO DO APLICATIVO) */}
      <div id="header-fixed-bar-ui" className="flex items-center justify-between py-2 px-4 border border-slate-100 bg-slate-50/50 rounded-full mb-4 max-w-[395px] w-full mx-auto">
        {/* Left Aspect: Camera Icon + Foto para... text */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-[#1A73E8] flex items-center justify-center text-white shadow-sm shrink-0">
            <Camera size={16} className="stroke-[2.5]" />
          </div>
          <span className="font-sans font-bold text-slate-800 text-sm tracking-tight">
            Foto
          </span>
        </div>

        {/* Center Aspect: Optional mini helpful state info */}
        <div className="hidden sm:flex items-center gap-1 text-[10px] text-slate-400 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-full font-sans font-medium">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block animate-pulse"></span>
          <span>Feed Ativo</span>
        </div>

        {/* Right Aspect: Enviar Button (Estilo o do Screenshot) */}
        <button
          id="fixed-bar-enviar-btn"
          onClick={() => {
            const event = new CustomEvent("trigger-direct-send");
            window.dispatchEvent(event);
          }}
          className="flex items-center gap-2 bg-[#219653] hover:bg-[#1E8449] text-white font-sans font-bold text-xs py-1.5 px-4 rounded-full shadow-sm transition-all text-center cursor-pointer"
        >
          <Send size={12} className="fill-white stroke-[1.5]" />
          <span>Enviar</span>
        </button>
      </div>

      {/* 2. JANELA MAIOR NO CENTRO (CÂMERA EM LAYOUT VERTICAL SMARTPHONE) */}
      <div 
        id="camera-device-viewport-frame" 
        className="relative mx-auto w-full max-w-[395px] aspect-[9/16] bg-slate-950 rounded-[28px] overflow-hidden border-4 border-slate-800 shadow-xl flex flex-col justify-between"
      >
        {/* Shutter flash effect overlay */}
        <AnimatePresence>
          {isShutterActive && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-white z-40"
              transition={{ duration: 0.15 }}
            />
          )}
        </AnimatePresence>

        {/* TOP OVERLAYS INSIDE CAMERA VIEWPORT */}
        <div className="absolute top-4 inset-x-4 flex items-center justify-between z-20 pointer-events-none">
          {/* Active recording state or flash state indicators */}
          <div>
            {isRecording ? (
              <div className="bg-red-600/90 backdrop-blur text-white font-mono text-[10px] px-2.5 py-1 rounded-full flex items-center gap-1.5 shadow-md">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                <span>REC {formatTime(recordingSeconds)}</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setFlashOn(!flashOn)}
                  className={`p-2 rounded-full pointer-events-auto backdrop-blur-md transition-all shadow ${
                    flashOn ? "bg-amber-400 text-slate-950" : "bg-black/50 text-white border border-white/10 hover:bg-black/75"
                  }`}
                  title="Flash"
                >
                  <Zap size={14} className={flashOn ? "fill-slate-950 stroke-none" : ""} />
                </button>
                <button
                  onClick={() => setShowGrid(!showGrid)}
                  className={`p-2 rounded-full pointer-events-auto backdrop-blur-md transition-all shadow ${
                    showGrid ? "bg-[#1A73E8] text-white" : "bg-black/50 text-white border border-white/10 hover:bg-black/75"
                  }`}
                  title="Grade"
                >
                  <Grid size={14} />
                </button>
              </div>
            )}
          </div>

          {/* Rotate camera capability on the top right (matches screenshot location element) */}
          {devices.length > 1 && (
            <button
              onClick={toggleCamera}
              className="p-2.5 bg-black/50 hover:bg-black/75 backdrop-blur-md border border-white/15 rounded-full pointer-events-auto text-white shadow transition-all flex items-center justify-center cursor-pointer"
              title="Alternar Câmera"
            >
              <RefreshCw size={15} />
            </button>
          )}
        </div>

        {/* IMMERSIVE CAMERA FEED CONTAINER */}
        <div className="w-full h-full relative overflow-hidden flex items-center justify-center bg-slate-900">
          
          {stream ? (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              className={`w-full h-full object-cover select-none pointer-events-none ${getZoomClass()}`}
            />
          ) : uploadedPreview ? (
            // Simulated feed using their custom upload picture!
            <img
              src={uploadedPreview}
              alt="Foto simulada"
              className={`w-full h-full object-cover select-none pointer-events-none ${getZoomClass()}`}
            />
          ) : (
            // Inactive placeholder UI with helpful trigger
            <div className="text-center p-6 flex flex-col items-center justify-center z-10 w-full px-8 pointer-events-auto">
              <div className="w-12 h-12 bg-slate-800/80 rounded-full flex items-center justify-center mb-3 border border-slate-700">
                <CameraOff className="w-6 h-6 text-slate-400" />
              </div>
              <p className="text-xs font-bold text-white mb-1 leading-snug">Câmera não iniciada</p>
              <p className="text-[10px] text-slate-400 mb-4 max-w-[200px] leading-relaxed mx-auto">
                Para um layout completo e realista, conceda acesso ou envie uma imagem local abaixo.
              </p>
              
              <button
                type="button"
                onClick={() => startCamera(activeDeviceId)}
                className="px-4 py-2 bg-[#1A73E8] hover:bg-[#1557B0] text-white rounded-full text-[11px] font-bold shadow transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Camera size={12} className="stroke-[2]" />
                Ativar Câmera real
              </button>
            </div>
          )}

          {/* 3. GRID OVERLAY */}
          {showGrid && (
            <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none z-10">
              <div className="border-r border-b border-white/15"></div>
              <div className="border-r border-b border-white/15"></div>
              <div className="border-b border-white/15"></div>
              <div className="border-r border-b border-white/15"></div>
              <div className="border-r border-b border-white/15"></div>
              <div className="border-b border-white/15"></div>
              <div className="border-r border-white/15"></div>
              <div className="border-r border-white/15"></div>
              <div></div>
            </div>
          )}

          {/* Camera Error Banner inside camera */}
          {cameraError && !stream && !uploadedPreview && (
            <div className="absolute bottom-28 inset-x-3 bg-red-950/85 backdrop-blur-md border border-red-500/30 rounded-xl p-2.5 flex items-start gap-2 z-10 mx-auto max-w-[320px]">
              <ShieldAlert className="text-red-405 shrink-0 mt-0.5" size={14} />
              <span className="text-[10px] text-red-200 leading-relaxed font-sans">{cameraError}</span>
            </div>
          )}
        </div>

        {/* 4. OVERLAID CONTROLS LAYOUT AT BLACK BOTTOM BAR (EXACTLY MATCHING THE PHOTO ATTACHMENT) */}
        <div id="camera-overlay-triggers-pnl" className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent pt-12 pb-6 px-4 flex flex-col gap-5 z-20 pointer-events-auto">
          
          {/* Row A: Mode Selection (FOTO / VÍDEO) on Left, Shutter in center, Zoom selections on Right */}
          <div className="flex items-center justify-between gap-1 w-full relative">
            
            {/* LADO ESQUERDO: SELETOR "FOTO" / "VÍDEO" (Estilo o do Screenshot) */}
            <div className="flex bg-black/60 backdrop-blur-md border border-white/10 rounded-full p-0.5 shadow">
              <button
                type="button"
                onClick={() => {
                  setActiveMode("foto");
                  if (isRecording) handleToggleRecord();
                }}
                className={`px-3 py-1.5 rounded-full text-[10px] font-bold tracking-wider font-sans transition-all cursor-pointer ${
                  activeMode === "foto"
                    ? "bg-[#F2C94C] text-slate-950 shadow"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                FOTO
              </button>
              <button
                type="button"
                onClick={() => setActiveMode("video")}
                className={`px-3 py-1.5 rounded-full text-[10px] font-bold tracking-wider font-sans transition-all cursor-pointer ${
                  activeMode === "video"
                    ? "bg-[#F2C94C] text-slate-950 shadow"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                VÍDEO
              </button>
            </div>

            {/* CENTRO: BOTÃO SHUTTER DE CAPTURA (Círculo Branco translúcido sofisticado) */}
            <div className="flex justify-center items-center">
              {activeMode === "foto" ? (
                <button
                  type="button"
                  onClick={handleCapture}
                  className="w-14 h-14 rounded-full border-[3.5px] border-white/95 bg-transparent hover:scale-105 active:scale-95 flex items-center justify-center p-[3px] transition-all cursor-pointer shadow-lg z-20"
                  title="Capturar Foto"
                >
                  <div className="w-full h-full bg-white rounded-full transition-all" />
                </button>
              ) : (
                // Shutter recording state
                <button
                  type="button"
                  onClick={handleToggleRecord}
                  className="w-14 h-14 rounded-full border-[3.5px] border-white/95 bg-transparent hover:scale-105 active:scale-95 flex items-center justify-center p-[3px] transition-all cursor-pointer shadow-lg z-20"
                  title={isRecording ? "Parar Gravação" : "Iniciar Gravação"}
                >
                  <div className={`transition-all ${isRecording ? "w-5 h-5 bg-red-650 rounded-sm" : "w-10 h-10 bg-red-600 rounded-full"}`} />
                </button>
              )}
            </div>

            {/* LADO DIREITO: BOTÕES DE ZOOM "0,5" "1x" "3x" (Estilo o do Screenshot) */}
            <div className="flex items-center bg-black/60 backdrop-blur-md border border-white/10 rounded-full p-0.5 shadow font-mono text-[9px]">
              {(["0,5", "1x", "3x"] as const).map(zoom => (
                <button
                  key={zoom}
                  type="button"
                  onClick={() => setZoomFactor(zoom)}
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition-all font-bold cursor-pointer ${
                    zoomFactor === zoom
                      ? "bg-[#F2C94C] text-slate-950 shadow"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  {zoom}
                </button>
              ))}
            </div>

          </div>

        </div>
      </div>

      {/* Upload and quick simulated photo inputs */}
      <div className="mt-5 flex gap-3 w-full max-w-[395px] mx-auto shrink-0 justify-between items-center text-xs">
        <input
          type="file"
          accept="image/*"
          ref={fileInputRef}
          onChange={handleFileChange}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="px-4 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 hover:text-slate-900 rounded-lg text-[11px] font-bold flex items-center gap-1.5 border border-slate-200 transition-all cursor-pointer"
        >
          <ImageIcon size={13} className="text-slate-500" />
          <span>Fazer Upload Local de Imagem</span>
        </button>

        {uploadedPreview && (
          <button
            type="button"
            onClick={() => {
              setUploadedPreview(null);
              if (!stream) startCamera(activeDeviceId);
            }}
            className="text-[10px] text-red-500 hover:text-red-700 hover:underline font-bold transition-all"
          >
            Limpar Preview
          </button>
        )}
      </div>

      {uploadedPreview && (
        <div className="bg-amber-50 border border-amber-200 p-3 rounded-lg text-[10px] text-amber-800 leading-normal max-w-[395px] mx-auto mt-2.5 flex gap-2">
          <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            <strong>Modo Simulado Ativo:</strong> Você carregou uma imagem! Ela está sendo mostrada no visor e as marcações de zoom incrustadas funcionarão ao bater novos cliques simulados.
          </span>
        </div>
      )}
    </div>
  );
}
