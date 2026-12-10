import Head from 'next/head';
import Script from 'next/script';
import parse from 'html-react-parser';
import { useState } from 'react';

function LandingHead({ markup }) {
  return <Head>{parse(markup)}</Head>;
}

function LandingInteractions() {
  const [loaded, setLoaded] = useState(0);
  const scripts = ['/js/hero-video.js', '/js/main.js', '/js/translations.js', '/js/language.js'];
  return scripts.slice(0, loaded + 1).map((src, index) => (
    <Script key={src} src={src} strategy="afterInteractive"
      onReady={() => setLoaded((value) => Math.max(value, index + 1))}
      onError={() => setLoaded((value) => Math.max(value, index + 1))} />
  ));
}

export default function LandingPage({ head, body }) {
  return <>
    <LandingHead markup={head} />
    {parse(body)}
    <LandingInteractions />
  </>;
}

export async function getServerSideProps({ res }) {
  const { load } = await import('cheerio');
  const { renderPage } = await import('../lib/landing-pages.js');
  const { renderPortfolio } = await import('../lib/portfolio.js');
  const $ = load(await renderPortfolio(await renderPage('home'), 'home'));
  $('script[src]').remove();
  $('head link[rel="icon"], head meta[charset], head meta[name="viewport"]').remove();
  $('head').append('<link rel="icon" href="/assets/skydio-icon.png" type="image/png">');
  res.setHeader('Cache-Control', 'no-cache');
  return { props: { head: $('head').html(), body: $('body').html() } };
}
