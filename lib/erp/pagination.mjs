export function paginationRange(requestedPage,totalPages){
 const pages=Number.isSafeInteger(totalPages)&&totalPages>0?totalPages:1;
 const page=Math.min(pages,Math.max(1,Number.isSafeInteger(requestedPage)?requestedPage:1));
 const start=Math.max(1,Math.min(page-2,pages-4));
 return {page,pages,numbers:Array.from({length:Math.min(5,pages)},(_,index)=>start+index),atStart:page===1,atEnd:page===pages};
}
