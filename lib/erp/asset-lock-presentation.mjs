export function assetLockPresentation(value){
 if(value==='Approved'||value==='Locked')return {state:'locked',label:'Locked · Disetujui',tone:'text-primary'};
 if(value==='Ditolak'||value==='Rejected')return {state:'rejected',label:'Rejected · Ditolak',tone:'text-destructive'};
 return {state:'pending',label:'Menunggu persetujuan',tone:'text-muted-foreground'};
}
