/** Rasterize the repository's original code-native SVG; no image edits/downloads. */
import {readFile,mkdir} from 'node:fs/promises';
import {chromium} from '@playwright/test';
const svg=await readFile('public/favicon.svg','utf8');
await mkdir('public/icons',{recursive:true});
const browser=await chromium.launch({headless:true});
try{
  for(const size of [192,512]){
    const page=await browser.newPage({viewport:{width:size,height:size},deviceScaleFactor:1});
    await page.setContent('<html><head><style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style></head><body>'+svg+'</body></html>');
    await page.locator('svg').screenshot({path:`public/icons/icon-${size}.png`,omitBackground:true});
    await page.close();
  }
}finally{await browser.close();}
console.log('Created original 192/512 PNG icons from public/favicon.svg.');
