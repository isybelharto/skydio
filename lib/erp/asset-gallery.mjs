export function imageGallery(assets=[]){
 return assets.flatMap(asset=>['Media','Sampul'].filter(field=>asset[field]?.key&&asset[field]?.type?.startsWith('image/')).map(field=>({asset,file:asset[field],field})));
}
export function galleryIndex(items,file){return items.findIndex(item=>item.file.key===file?.key);}
export function swipeStep(start,end){
 if(!start||!end)return 0;
 const dx=end.x-start.x,dy=end.y-start.y;
 return Math.abs(dx)>=60&&Math.abs(dx)>Math.abs(dy)*1.5?(dx<0?1:-1):0;
}
