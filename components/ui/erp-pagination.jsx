"use client";
import {ChevronLeft,ChevronRight} from 'lucide-react';
import {Button} from './button';
import {Pagination,PaginationContent,PaginationItem} from './pagination';
import {paginationRange} from '@/lib/erp/pagination.mjs';
import styles from './erp-pagination.module.css';

export default function ErpPagination({page,pages,onPageChange,disabled=false,label='Halaman daftar data'}){
 const range=paginationRange(page,pages);
 return <Pagination className={styles.root} aria-label={label}><PaginationContent className={styles.list}>
  <PaginationItem><Button type="button" size="sm" variant="outline" className={styles.control} disabled={disabled||range.atStart} aria-label="Halaman pertama" onClick={()=>onPageChange(1)}>Pertama</Button></PaginationItem>
  <PaginationItem><Button type="button" size="sm" variant="outline" className={`${styles.control} ${styles.icon}`} disabled={disabled||range.atStart} aria-label="Halaman sebelumnya" onClick={()=>onPageChange(range.page-1)}><ChevronLeft aria-hidden="true"/></Button></PaginationItem>
  {range.numbers.map(number=><PaginationItem key={number}><Button type="button" size="sm" variant={number===range.page?'default':'outline'} className={`${styles.control} ${styles.number}`} aria-label={'Halaman '+number} aria-current={number===range.page?'page':undefined} disabled={disabled} onClick={()=>onPageChange(number)}>{number}</Button></PaginationItem>)}
  <PaginationItem><Button type="button" size="sm" variant="outline" className={`${styles.control} ${styles.icon}`} disabled={disabled||range.atEnd} aria-label="Halaman berikutnya" onClick={()=>onPageChange(range.page+1)}><ChevronRight aria-hidden="true"/></Button></PaginationItem>
  <PaginationItem><Button type="button" size="sm" variant="outline" className={styles.control} disabled={disabled||range.atEnd} aria-label="Halaman terakhir" onClick={()=>onPageChange(range.pages)}>Terakhir</Button></PaginationItem>
 </PaginationContent></Pagination>;
}
