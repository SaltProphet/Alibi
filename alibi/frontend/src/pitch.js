// Lightweight YIN fundamental-frequency estimator. Audio stays in the browser.
export const NOTE_NAMES=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
export function noteFromHz(hz){
 if(!Number.isFinite(hz)||hz<=0)return null;
 const midi=69+12*Math.log2(hz/440), nearest=Math.round(midi);
 return {hz,midi,name:NOTE_NAMES[((nearest%12)+12)%12]+(Math.floor(nearest/12)-1),cents:Math.round((midi-nearest)*100)};
}
export function estimatePitch(samples,sampleRate){
 // Decimation averages adjacent samples before correlation; no external DSP library.
 const step=Math.max(1,Math.floor(sampleRate/12000)), sr=sampleRate/step, n=Math.floor(samples.length/step);
 const x=new Float32Array(n);let mean=0,energy=0;
 for(let i=0;i<n;i++){let v=0;for(let k=0;k<step;k++)v+=samples[i*step+k];x[i]=v/step;mean+=x[i]}
 mean/=n;for(let i=0;i<n;i++){x[i]-=mean;energy+=x[i]*x[i]}
 const rms=Math.sqrt(energy/n), db=rms>0?20*Math.log10(rms):-Infinity;
 const result={hz:null,confidence:0,db};if(rms<0.001||!Number.isFinite(rms))return result;
 const minLag=Math.max(2,Math.floor(sr/1000)), maxLag=Math.min(Math.ceil(sr/45),Math.floor(n/2)-1);
 if(maxLag<=minLag)return result;
 const length=n-maxLag, d=new Float64Array(maxLag+1);let sum=0;
 for(let lag=1;lag<=maxLag;lag++) {let diff=0;for(let i=0;i<length;i++){const z=x[i]-x[i+lag];diff+=z*z}sum+=diff;d[lag]=sum===0?1:diff*lag/sum}
 let lag=minLag;for(;lag<maxLag;lag++){if(d[lag]<0.15){while(lag+1<=maxLag&&d[lag+1]<d[lag])lag++;break}}
 if(lag>=maxLag){lag=minLag;for(let j=minLag+1;j<=maxLag;j++)if(d[j]<d[lag])lag=j}
 const confidence=1-d[lag];if(confidence<0.80)return {...result,confidence};
 const a=d[lag-1],b=d[lag],c=d[lag+1];const denom=2*(a-2*b+c);const offset=Number.isFinite(denom)&&Math.abs(denom)>1e-12?Math.max(-.5,Math.min(.5,(a-c)/denom)):0;
 const hz=sr/(lag+offset);return hz>=45&&hz<=1000?{hz,confidence,db}:result;
}
function quantile(sorted,p){const h=(sorted.length-1)*p,i=Math.floor(h);return sorted[i]+(sorted[Math.min(i+1,sorted.length-1)]-sorted[i])*(h-i)}
export function summarizePitch(frames){
 const values=frames.filter(f=>Number.isFinite(f.hz)&&f.hz>0).map(f=>f.hz).sort((a,b)=>a-b);
 if(values.length<5)return null;
 const counts=new Map();for(const hz of values){const midi=Math.round(noteFromHz(hz).midi);counts.set(midi,(counts.get(midi)||0)+1)}
 const common=[...counts].sort((a,b)=>b[1]-a[1])[0][0];
 const low=noteFromHz(quantile(values,.05)),high=noteFromHz(quantile(values,.95));
 return {low,high,median:noteFromHz(quantile(values,.5)),common:noteFromHz(440*2**((common-69)/12)),min:noteFromHz(values[0]),max:noteFromHz(values.at(-1)),semitones:Math.round((high.midi-low.midi)*10)/10,samples:values.length};
}
