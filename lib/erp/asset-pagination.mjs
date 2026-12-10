export const assetPageSize=15;

export function assetPage(rows,requestedPage=1){
  const pages=Math.max(1,Math.ceil(rows.length/assetPageSize));
  const page=Math.min(pages,Math.max(1,Number.isSafeInteger(requestedPage)?requestedPage:1));
  const first=Math.max(1,Math.min(page-2,pages-4));
  return {page,pages,total:rows.length,
    rows:rows.slice((page-1)*assetPageSize,page*assetPageSize),
    start:rows.length?(page-1)*assetPageSize+1:0,
    end:Math.min(page*assetPageSize,rows.length),
    numbers:Array.from({length:Math.min(5,pages)},(_,index)=>first+index)};
}
