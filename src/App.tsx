import React, { useState, useEffect } from 'react';
import { 
  Menu, User, PenLine, Clipboard, Trash2, Mic, 
  ChevronDown, ChevronUp, Settings, Activity, Volume2,
  Download, Loader2
} from 'lucide-react';

export default function App() {
  const [models, setModels] = useState<string[]>(['kokoro']);
  const [voices, setVoices] = useState<string[]>([
    "af_alloy", "af_aoede", "af_bella", "af_heart", "af_jadzia", "af_jessica",
    "af_kore", "af_nicole", "af_nova", "af_river", "af_sarah", "af_sky", "af_v0",
    "af_v0bella", "af_v0irulan", "af_v0nicole", "af_v0sarah", "af_v0sky", "am_adam",
    "am_echo", "am_eric", "am_fenrir", "am_liam", "am_michael", "am_onyx", "am_puck",
    "am_santa", "am_v0adam", "am_v0gurney", "am_v0michael", "bf_alice", "bf_emma",
    "bf_lily", "bf_v0emma", "bf_v0isabella", "bm_daniel", "bm_fable", "bm_george",
    "bm_lewis", "bm_v0george", "bm_v0lewis", "ef_dora", "em_alex", "em_santa",
    "ff_siwis", "hf_alpha", "hf_beta", "hm_omega", "hm_psi", "if_sara", "im_nicola",
    "jf_alpha", "jf_gongitsune", "jf_nezumi", "jf_tebukuro", "jm_kumo", "pf_dora",
    "pm_alex", "pm_santa", "zf_xiaobei", "zf_xiaoni", "zf_xiaoxiao", "zf_xiaoyi",
    "zm_yunjian", "zm_yunxi", "zm_yunxia", "zm_yunyang"
  ]);
  
  const [inputText, setInputText] = useState('');
  const [model, setModel] = useState('kokoro');
  const [voice, setVoice] = useState('af_heart');
  const [speed, setSpeed] = useState(1.0);
  const [responseFormat, setResponseFormat] = useState('mp3');
  const [downloadFormat, setDownloadFormat] = useState('mp3');
  const [stream, setStream] = useState(true);
  
  const [normalization, setNormalization] = useState({
    unit_normalization: false,
    url_normalization: true,
    email_normalization: true,
    phone_normalization: true,
    optional_pluralization_normalization: true,
    replace_remaining_symbols: true
  });

  const [isGenerating, setIsGenerating] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [voiceModelOpen, setVoiceModelOpen] = useState(true);

  useEffect(() => {
    fetch('https://kokoro.lordpatil.com/v1/models')
      .then(res => res.json())
      .then(data => {
        if (data.data) setModels(data.data.map((m: any) => m.id || m));
        else if (Array.isArray(data)) setModels(data);
      })
      .catch(console.error);

    fetch('https://kokoro.lordpatil.com/v1/audio/voices')
      .then(res => res.json())
      .then(data => {
        if (data.voices) setVoices(data.voices);
        else if (Array.isArray(data)) setVoices(data);
      })
      .catch(console.error);
  }, []);

  const handleGenerate = async () => {
    if (!inputText.trim()) return;
    
    setIsGenerating(true);
    setAudioUrl(null);
    setDownloadUrl(null);
    
    let textToProcess = inputText.trim();
    
    let isUrl = false;
    try {
      new URL(textToProcess);
      isUrl = true;
    } catch {
      isUrl = false;
    }

    if (isUrl) {
      try {
        const extractRes = await fetch('https://browser-text-api.lordpatil.com/extract', {
          method: 'POST',
          headers: {
            'accept': 'application/json',
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ url: textToProcess })
        });
        
        if (!extractRes.ok) {
          throw new Error(`Extraction API Error: ${extractRes.status} ${extractRes.statusText}`);
        }
        
        const extractData = await extractRes.json();
        if (extractData && extractData.text) {
          textToProcess = extractData.text;
        } else {
          throw new Error("No text returned from extraction API");
        }
      } catch (e: any) {
        console.error("Failed to extract text from URL", e);
        alert(`Failed to extract text from URL: ${e.message || 'Unknown error'}`);
        setIsGenerating(false);
        return; // Abort generation so it doesn't read the URL aloud
      }
    }

    try {
      const payload = {
        model,
        input: textToProcess,
        voice,
        response_format: responseFormat,
        download_format: downloadFormat,
        speed,
        stream,
        return_download_link: true,
        normalization_options: {
          normalize: true,
          ...normalization
        }
      };

      const res = await fetch('https://kokoro.lordpatil.com/v1/audio/speech', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(`API Error ${res.status}: ${errorText}`);
      }

      const downloadPath = res.headers.get('X-Download-Path');
      if (downloadPath) {
        setDownloadUrl(`https://kokoro.lordpatil.com${downloadPath}`);
      }

      if (stream && res.body) {
        const mimeType = responseFormat === 'mp3' ? 'audio/mpeg' : 
                         responseFormat === 'opus' ? 'audio/ogg; codecs=opus' : 
                         responseFormat === 'wav' ? 'audio/wav' : 
                         responseFormat === 'flac' ? 'audio/flac' : 'audio/mpeg';
        
        if (window.MediaSource && MediaSource.isTypeSupported(mimeType)) {
          const mediaSource = new MediaSource();
          const url = URL.createObjectURL(mediaSource);
          setAudioUrl(url);
          
          mediaSource.addEventListener('sourceopen', async () => {
            try {
              const sourceBuffer = mediaSource.addSourceBuffer(mimeType);
              const reader = res.body!.getReader();
              
              const processStream = async () => {
                try {
                  while (true) {
                    const { done, value } = await reader.read();
                    if (done) {
                      if (mediaSource.readyState === 'open') {
                        mediaSource.endOfStream();
                      }
                      setIsGenerating(false);
                      break;
                    }
                    
                    if (value) {
                      if (sourceBuffer.updating) {
                        await new Promise(resolve => sourceBuffer.addEventListener('updateend', resolve, { once: true }));
                      }
                      if (mediaSource.readyState === 'open') {
                        sourceBuffer.appendBuffer(value);
                        await new Promise(resolve => sourceBuffer.addEventListener('updateend', resolve, { once: true }));
                      }
                    }
                  }
                } catch (err) {
                  console.error("Stream processing error:", err);
                  setIsGenerating(false);
                }
              };
              
              processStream();
            } catch (e) {
              console.error("SourceBuffer error:", e);
              setIsGenerating(false);
            }
          });
        } else {
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          setAudioUrl(url);
          if (!downloadPath) setDownloadUrl(url);
          setIsGenerating(false);
        }
      } else {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        setAudioUrl(url);
        if (!downloadPath) setDownloadUrl(url);
        setIsGenerating(false);
      }
      
    } catch (e: any) {
      console.error(e);
      alert(`Failed to generate speech: ${e.message || 'Unknown error'}`);
      setIsGenerating(false);
    }
  };

  const Checkbox = ({ label, checked, onChange }: { label: string, checked: boolean, onChange: (c: boolean) => void }) => (
    <label className="flex items-center justify-between cursor-pointer group">
      <span className="text-sm text-gray-700">{label}</span>
      <div className={`w-5 h-5 rounded flex items-center justify-center border transition-colors ${checked ? 'bg-[#F26B27] border-[#F26B27]' : 'border-gray-300 bg-white'}`}>
        {checked && <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>}
      </div>
      <input type="checkbox" className="hidden" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );

  return (
    <div className="min-h-screen bg-[#F5F5F3] font-sans pb-32">
      <div className="max-w-md mx-auto bg-[#F5F5F3] min-h-screen relative shadow-2xl">
        {/* Header */}
        <header className="flex items-center justify-between p-4 bg-[#F5F5F3]">
          <button className="p-2 bg-[#FEF0E6] text-[#F26B27] rounded-full">
            <Menu size={20} />
          </button>
          <h1 className="text-xl font-bold text-gray-900">Kokoro TTS</h1>
          <button className="p-2 bg-[#FEF0E6] text-[#F26B27] rounded-full">
            <User size={20} />
          </button>
        </header>

        {/* Input Section */}
        <div className="px-4 py-2">
          <div className="flex items-center gap-2 mb-2 text-gray-500">
            <PenLine size={16} className="text-[#F26B27]" />
            <span className="text-sm font-semibold uppercase tracking-wider">Input Text or URL</span>
          </div>
          <div className="relative bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <textarea
              className="w-full h-40 p-4 resize-none focus:outline-none text-gray-700 placeholder-gray-400"
              placeholder="Enter your text or paste a URL here..."
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
            />
            <div className="absolute bottom-3 right-3 flex gap-2">
              <button 
                onClick={() => navigator.clipboard.readText().then(text => setInputText(prev => prev + text)).catch(() => {})}
                className="p-2 bg-gray-100 text-gray-500 rounded-lg hover:bg-gray-200 transition-colors"
                title="Paste from clipboard"
              >
                <Clipboard size={16} />
              </button>
              <button 
                onClick={() => setInputText('')}
                className="p-2 bg-gray-100 text-gray-500 rounded-lg hover:bg-gray-200 transition-colors"
                title="Clear text"
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* Audio Player */}
        {audioUrl && (
          <div className="px-4 py-2">
            <div className="bg-white rounded-2xl border border-[#F26B27]/30 shadow-sm p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-gray-900">Generated Audio</h3>
                {downloadUrl && (
                  <a href={downloadUrl} download={`speech.${downloadFormat}`} className="text-[#F26B27] hover:bg-[#FEF0E6] p-1.5 rounded-lg transition-colors">
                    <Download size={18} />
                  </a>
                )}
              </div>
              <audio src={audioUrl} controls autoPlay className="w-full h-10" />
            </div>
          </div>
        )}

        {/* Voice & Model Section */}
        <div className="px-4 py-2">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4">
            <div className="flex items-center justify-between cursor-pointer" onClick={() => setVoiceModelOpen(!voiceModelOpen)}>
              <div className="flex items-center gap-3">
                <Mic size={20} className="text-[#F26B27]" />
                <h2 className="text-base font-bold text-gray-900">Voice & Model</h2>
              </div>
              {voiceModelOpen ? <ChevronUp size={20} className="text-gray-400" /> : <ChevronDown size={20} className="text-gray-400" />}
            </div>
            
            {voiceModelOpen && (
              <div className="mt-4 space-y-4">
                <div>
                  <label className="block text-sm text-gray-500 mb-1">Model</label>
                  <div className="relative">
                    <select 
                      className="w-full appearance-none bg-gray-50 border border-gray-200 text-gray-900 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-[#F26B27]/20 focus:border-[#F26B27]"
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                    >
                      {models.map(m => <option key={m} value={m}>{m}</option>)}
                    </select>
                    <ChevronDown size={16} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  </div>
                </div>
                <div>
                  <label className="block text-sm text-gray-500 mb-1">Voice</label>
                  <div className="relative">
                    <select 
                      className="w-full appearance-none bg-gray-50 border border-gray-200 text-gray-900 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-[#F26B27]/20 focus:border-[#F26B27]"
                      value={voice}
                      onChange={(e) => setVoice(e.target.value)}
                    >
                      {voices.map(v => <option key={v} value={v}>{v}</option>)}
                    </select>
                    <ChevronDown size={16} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Settings Section */}
        <div className="px-4 py-2">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4">
            <div className="flex items-center gap-3 mb-6">
              <Settings size={20} className="text-[#F26B27]" />
              <h2 className="text-base font-bold text-gray-900">Settings</h2>
            </div>
            
            <div className="mb-6">
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-gray-900">Speed</label>
                <span className="text-xs font-bold text-[#F26B27] bg-[#FEF0E6] px-2 py-1 rounded-md">{speed.toFixed(1)}x</span>
              </div>
              <input 
                type="range" 
                min="0.25" max="4.0" step="0.25" 
                value={speed} 
                onChange={(e) => setSpeed(parseFloat(e.target.value))}
                className="w-full h-2 bg-[#FEF0E6] rounded-lg appearance-none cursor-pointer accent-[#F26B27]"
              />
            </div>

            <div className="grid grid-cols-2 gap-4 mb-6">
              <div>
                <label className="block text-sm text-gray-500 mb-1">Response</label>
                <div className="relative">
                  <select 
                    className="w-full appearance-none bg-gray-50 border border-gray-200 text-gray-900 rounded-xl px-4 py-2 focus:outline-none"
                    value={responseFormat}
                    onChange={(e) => setResponseFormat(e.target.value)}
                  >
                    {['mp3', 'opus', 'flac', 'wav', 'pcm'].map(f => <option key={f} value={f}>{f.toUpperCase()}</option>)}
                  </select>
                  <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                </div>
              </div>
              <div>
                <label className="block text-sm text-gray-500 mb-1">Download</label>
                <div className="relative">
                  <select 
                    className="w-full appearance-none bg-gray-50 border border-gray-200 text-gray-900 rounded-xl px-4 py-2 focus:outline-none"
                    value={downloadFormat}
                    onChange={(e) => setDownloadFormat(e.target.value)}
                  >
                    {['mp3', 'opus', 'flac', 'wav', 'pcm'].map(f => <option key={f} value={f}>{f.toUpperCase()}</option>)}
                  </select>
                  <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-gray-100">
              <div className="flex items-center gap-2 text-gray-700">
                <Activity size={16} className="text-gray-400" />
                <span className="text-sm font-medium">Stream Response</span>
              </div>
              <button 
                onClick={() => setStream(!stream)}
                className={`w-12 h-6 rounded-full transition-colors relative ${stream ? 'bg-[#F26B27]' : 'bg-gray-200'}`}
              >
                <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${stream ? 'translate-x-7' : 'translate-x-1'}`} />
              </button>
            </div>
          </div>
        </div>

        {/* Normalization Section */}
        <div className="px-4 py-2 mb-6">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4">
            <div className="flex items-center gap-3 mb-4">
              <Activity size={20} className="text-[#F26B27]" />
              <h2 className="text-base font-bold text-gray-900">Normalization</h2>
            </div>
            
            <div className="grid grid-cols-2 gap-y-4 gap-x-2">
              <Checkbox label="Unit" checked={normalization.unit_normalization} onChange={(c) => setNormalization({...normalization, unit_normalization: c})} />
              <Checkbox label="URL" checked={normalization.url_normalization} onChange={(c) => setNormalization({...normalization, url_normalization: c})} />
              <Checkbox label="Email" checked={normalization.email_normalization} onChange={(c) => setNormalization({...normalization, email_normalization: c})} />
              <Checkbox label="Phone" checked={normalization.phone_normalization} onChange={(c) => setNormalization({...normalization, phone_normalization: c})} />
              <Checkbox label="Plurals" checked={normalization.optional_pluralization_normalization} onChange={(c) => setNormalization({...normalization, optional_pluralization_normalization: c})} />
              <Checkbox label="Symbols" checked={normalization.replace_remaining_symbols} onChange={(c) => setNormalization({...normalization, replace_remaining_symbols: c})} />
            </div>
          </div>
        </div>

        {/* Generate Button (Sticky Bottom) */}
        <div className="fixed bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-[#F5F5F3] via-[#F5F5F3] to-transparent pb-6 z-10 pointer-events-none">
          <div className="max-w-md mx-auto pointer-events-auto">
            <button 
              onClick={handleGenerate}
              disabled={isGenerating || !inputText.trim()}
              className="w-full bg-[#F26B27] hover:bg-[#E05A19] disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-bold py-4 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-[#F26B27]/20 transition-all"
            >
              {isGenerating ? <Loader2 size={24} className="animate-spin" /> : <Volume2 size={24} />}
              <span>{isGenerating ? 'Generating...' : 'Generate Speech'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
