const t=performance.now(); setTimeout(()=>console.log(`timer fired after ${(performance.now()-t).toFixed(1)} ms`),50);
