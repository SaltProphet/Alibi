import React,{useEffect,useRef,useState} from 'react';
import {estimatePitch,noteFromHz,summarizePitch} from './pitch.js';
import './voice-analysis.css';
const fmt=n=>n?`${n.name} · ${n.hz.toFixed(1)} Hz`:'—';
export default function VoiceAnalysis({disabled,onStart}){
 const [state,setState]=useState('idle'),[error,setError]=useState(''),[devices,setDevices]=useState([]),[device,setDevice]=useState(''),[elapsed,setElapsed]=useState(0),[level,setLevel]=useState(null),[current,setCurrent]=useState(null),[summary,setSummary]=useState(null),[frameCount,setFrameCount]=useState(0),[inputLabel,setInputLabel]=useState('');
 const run=useRef(0),active=useRef(null),frames=useRef([]),mounted=useRef(true);
 function close(){const a=active.current;active.current=null;if(!a)return;clearInterval(a.timer);a.stream.getTracks().forEach(t=>t.stop());a.ctx.close().catch(()=>{})}
 function stop(){run.current++;close();setState('done');setCurrent(null);setFrameCount(frames.current.length);setSummary(summarizePitch(frames.current))}
 async function listDevices(){try{const values=await navigator.mediaDevices.enumerateDevices();if(mounted.current)setDevices(values.filter(d=>d.kind==='audioinput'))}catch{}}
 useEffect(()=>{mounted.current=true;listDevices();const media=navigator.mediaDevices;media?.addEventListener?.('devicechange',listDevices);return()=>{mounted.current=false;run.current++;close();media?.removeEventListener?.('devicechange',listDevices)}},[]);
 // Do not analyze Alibi's playback or share a microphone with Record & Edit.
 useEffect(()=>{if(disabled&&(state==='listening'||state==='requesting'))stop()},[disabled,state]);
 useEffect(()=>{const handle=e=>{if(['AUDIO','VIDEO'].includes(e.target?.tagName)&&active.current)stop()};document.addEventListener('play',handle,true);return()=>document.removeEventListener('play',handle,true)},[]);
 async function start(){
  if(disabled||state==='requesting'||state==='listening')return;
  const token=++run.current;frames.current=[];setError('');setSummary(null);setCurrent(null);setElapsed(0);setFrameCount(0);setLevel(null);setInputLabel('');setState('requesting');
  let stream,ctx;
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw Error('Microphone access requires localhost or HTTPS and a supported browser.');
   onStart?.();
   stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:false,...(device?{deviceId:{exact:device}}:{})}});
   if(token!==run.current||!mounted.current){stream.getTracks().forEach(t=>t.stop());return}
   ctx=new (window.AudioContext||window.webkitAudioContext)();await ctx.resume();
   if(token!==run.current||!mounted.current){stream.getTracks().forEach(t=>t.stop());await ctx.close();return}
   const src=ctx.createMediaStreamSource(stream),analyser=ctx.createAnalyser();analyser.fftSize=4096;src.connect(analyser); // Never connect to speakers.
   const buffer=new Float32Array(analyser.fftSize),begin=performance.now();let lastReport=0;
   const a={stream,ctx,src,analyser,timer:null};active.current=a;
   setInputLabel(stream.getAudioTracks()[0]?.label||'Default microphone');setState('listening');listDevices();
   a.timer=setInterval(()=>{
    if(run.current!==token)return;
    const seconds=(performance.now()-begin)/1000;analyser.getFloatTimeDomainData(buffer);const pitch=estimatePitch(buffer,ctx.sampleRate);
    setElapsed(seconds);setLevel(pitch.db);setCurrent(pitch.hz?noteFromHz(pitch.hz):null);
    if(pitch.hz)frames.current.push({hz:pitch.hz,t:seconds});
    if(seconds-lastReport>=.5){setSummary(summarizePitch(frames.current));setFrameCount(frames.current.length);lastReport=seconds}
   },100);
   stream.getAudioTracks().forEach(track=>track.addEventListener('ended',()=>{if(run.current===token){stop();setError('The microphone disconnected. Your partial results are preserved.')}},{once:true}));
  }catch(e){stream?.getTracks().forEach(t=>t.stop());ctx?.close().catch(()=>{});if(run.current===token&&mounted.current){setError(e.message||String(e));setState('idle')}}
 }
 const listening=state==='listening',pending=state==='requesting';
 return <section className="panel va-workspace" aria-label="Voice pitch analysis">
  <div className="section va-top"><div><h2>Microphone analysis</h2><p className="muted">Talk normally or sing. Start and stop to measure the pitch range of that session.</p></div><span className="va-local">Local · no recording saved</span></div>
  <div className="va-controls"><label>Microphone<select value={device} onChange={e=>setDevice(e.target.value)} disabled={listening||pending}><option value="">System default</option>{devices.filter(d=>d.deviceId&&d.deviceId!=='default').map((d,i)=><option key={d.deviceId} value={d.deviceId}>{d.label||`Microphone ${i+1}`}</option>)}</select></label><button className="accent" disabled={disabled} onClick={listening||pending?stop:start}>{pending?'Cancel':listening?'Stop analysis':'Start analysis'}</button><span role="status">{listening?`Listening · ${elapsed.toFixed(1)} s`:pending?'Waiting for microphone…':state==='done'?'Finished':'Ready'}</span></div>
  {inputLabel&&<p className="muted">Input: {inputLabel}</p>}{error&&<p role="alert" className="va-error">{error}</p>}{disabled&&<p className="muted">Stop the other recording before analyzing your microphone.</p>}
  <div className="va-live"><div><span>Current pitch</span><strong>{current?.name||'—'}</strong><small>{current?`${current.hz.toFixed(1)} Hz · ${current.cents>0?'+':''}${current.cents} cents`:'Speak or hum when listening'}</small></div><div><span>Input level (RMS)</span><strong>{Number.isFinite(level)?`${level.toFixed(1)} dBFS`:'—'}</strong><meter min="-80" max="0" value={Number.isFinite(level)?Math.max(-80,Math.min(0,level)):-80} aria-label="Input level"/></div></div>
  <h3>Session results</h3><div className="va-results"><div><span>Typical pitch</span><b>{fmt(summary?.median)}</b></div><div><span>Most frequent note</span><b>{fmt(summary?.common)}</b></div><div><span>Typical low (5th percentile)</span><b>{fmt(summary?.low)}</b></div><div><span>Typical high (95th percentile)</span><b>{fmt(summary?.high)}</b></div><div><span>Observed lowest / highest</span><b>{summary?`${summary.min.name} – ${summary.max.name}`:'—'}</b><small>{summary?`${summary.min.hz.toFixed(1)} – ${summary.max.hz.toFixed(1)} Hz`:'Not measured'}</small></div><div><span>Typical span</span><b>{summary?`${summary.semitones} semitones`:'—'}</b></div></div>
  <p className="muted">{summary?`${summary.samples} voiced measurements. Typical range excludes the outer 5% at each end.`:frameCount?'More voiced measurements are needed.':'No reliable voiced pitch measured yet.'} Speech pitch is not a key or a singing-range classification. For your comfortable singing range, run a separate session and sing low to high without strain.</p>
 </section>
}
