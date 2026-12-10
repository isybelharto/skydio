import Head from 'next/head';
import '../styles/shadcn.css';

export default function App({ Component, pageProps }) {
  return <><Head><link rel="stylesheet" href="/workspace-type.css" /></Head><Component {...pageProps} /></>;
}
