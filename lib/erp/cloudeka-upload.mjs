export const maxErpUploadBytes = 1_000_000_000;

export function uploadToCloudeka(file, { url, headers }, onProgress) {
  return new Promise((resolve,reject) => {
    const request = new XMLHttpRequest();
    const fail = message => reject(new Error(message));
    request.open("PUT",url);
    request.timeout=30*60*1000;
    for (const [name,value] of Object.entries(headers)) request.setRequestHeader(name,value);
    if(onProgress)request.upload.onprogress=event=>{if(event.lengthComputable)onProgress(event.loaded/event.total);};
    request.onload=()=>{
      if(request.status===412||(request.status>=200&&request.status<300))resolve();
      else fail("Cloudeka menolak upload (HTTP "+request.status+").");
    };
    request.onerror=()=>fail("Koneksi upload ke Cloudeka terputus. Periksa koneksi lalu coba lagi.");
    request.ontimeout=()=>fail("Upload ke Cloudeka melewati batas 30 menit.");
    request.onabort=()=>fail("Upload ke Cloudeka dibatalkan sebelum selesai.");
    request.send(file);
  });
}
