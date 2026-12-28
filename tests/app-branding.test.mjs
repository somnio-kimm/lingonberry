import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {APP_NAME} from '../web/js/shared/app-config.js';
import {prepareBugReport} from '../web/js/shared/bug-report.js';
import {collectBugDiagnostics} from '../web/js/shared/bug-diagnostics.js';

test('App Store signing and Capacitor use the same Lingonberry bundle identifier',async()=>{
 const config=JSON.parse(await readFile(new URL('../mobile/capacitor.config.json',import.meta.url),'utf8'));
 const plist=await readFile(new URL('../mobile/ios/App/App/Info.plist',import.meta.url),'utf8');
 const html=await readFile(new URL('../web/index.html',import.meta.url),'utf8');
 const project=await readFile(new URL('../mobile/ios/App/App.xcodeproj/project.pbxproj',import.meta.url),'utf8');
 assert.equal(APP_NAME,'Lingonberry');assert.equal(config.appName,APP_NAME);
 assert.equal(config.appId,'com.somnio.lingonberry');
 assert.deepEqual([...project.matchAll(/PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/gu)].map(match=>match[1]),[config.appId,config.appId]);
 assert.match(plist,/<key>CFBundleDisplayName<\/key>\s*<string>Lingonberry<\/string>/);
 assert.match(html,/<title>Lingonberry<\/title>/);
});

test('renamed app reports retain study-language context',async()=>{
 const diagnostics=await collectBugDiagnostics({app:APP_NAME,studyLanguage:'ja',webVersion:'0.1.0'},{});
 assert.match(diagnostics,/App: Lingonberry/);assert.match(diagnostics,/Study language: ja/);
 const url=new URL(prepareBugReport({app:APP_NAME,diagnostics}).url);
 assert.ok(url.searchParams.get('entry.758401732').endsWith(diagnostics));
});

test('native icon catalogue points to a square opaque 1024px PNG',async()=>{
 const folder=new URL('../mobile/ios/App/App/Assets.xcassets/AppIcon.appiconset/',import.meta.url);
 const catalogue=JSON.parse(await readFile(new URL('Contents.json',folder),'utf8'));
 const icon=await readFile(new URL(catalogue.images[0].filename,folder));
 assert.equal(icon.subarray(1,4).toString(),'PNG');
 assert.equal(icon.readUInt32BE(16),1024);assert.equal(icon.readUInt32BE(20),1024);
 assert.equal(icon[25],2,'App icon must be RGB without an alpha channel');
});
