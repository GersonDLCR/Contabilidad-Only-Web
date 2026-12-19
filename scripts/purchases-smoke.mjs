import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {cpSync,existsSync,mkdtempSync,rmSync,symlinkSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {setTimeout as sleep} from "node:timers/promises";
import {chromium,expect} from "@playwright/test";
import {modules as M} from "../lib/catalog.mjs";
import {randomBytes} from "node:crypto";
assert(existsSync(".next/BUILD_ID"),"Ejecuta npm run build primero");
const dir=mkdtempSync(join(tmpdir(),"mena-ui-"));
let server,closed,browser;
try{
 for(const item of ["package.json","public",".next"]) cpSync(item,join(dir,item),{recursive:true,filter:p=>!["cache","dev"].includes(p.split(/[\\/]/).pop())});
 symlinkSync(resolve("node_modules"),join(dir,"node_modules"),"junction");
 writeFileSync(join(dir,"test.key"),randomBytes(32),{mode:0o600});
 server=spawn(process.execPath,[resolve("node_modules/next/dist/bin/next"),"start","-H","127.0.0.1","-p","0"],{cwd:dir,stdio:["ignore","pipe","inherit"],env:{...process.env,NO_COLOR:"1",MENA_KEY_FILE:join(dir,"test.key")}});
 closed=once(server,"close");
 let out="";server.stdout.on("data",c=>out+=c);
 for(let i=0;i<300&&!out.includes("Ready")&&server.exitCode===null;i++)await sleep(100);
 const url=out.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
 assert(url&&out.includes("Ready"),out||"Servidor no disponible");
 browser=await chromium.launch({executablePath:process.env.MENA_CHROMIUM_PATH||undefined,args:["--no-sandbox"]});
 const ctx=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true,reducedMotion:"reduce"});
 const page=await ctx.newPage(),errors=[];
 page.setDefaultTimeout(8000);console.log("Chromium listo",url);
 page.on("pageerror",e=>errors.push(e.message));
 await page.goto(url);
 console.log("Página abierta");
 const pass="Prueba-local-UI123";
 await page.locator("input[name=Clave]").fill(pass);
 await page.locator("input[name=repetir]").fill(pass);
 await page.getByRole("button",{name:"Crear contraseña"}).click();
 await page.getByRole("button",{name:"Ingresar",exact:true}).waitFor();
 await page.locator("input[name=Clave]").fill(pass);
 await page.getByRole("button",{name:"Ingresar",exact:true}).click();
 await page.locator("article h1").waitFor();
 console.log("Sesión iniciada");
 const go=async k=>{
   console.log("Vista",k);
   const box=page.getByRole("textbox",{name:"Buscar en todos los módulos"});
   await box.fill(M[k].t);
   await page.locator(".finder section").getByRole("button",{name:M[k].t,exact:true}).first().click();
   await expect(page.locator("article h1")).toHaveText(M[k].t);
 };




 await go("purchase");
 const panel=page.locator(".purchase-panel");
 await expect(panel).toBeVisible();
 await panel.getByRole("button",{name:"Recepción multilínea"}).click();
 await expect(panel.getByLabel("Guía / remisión (opcional)")).toBeVisible();
 await expect(panel.getByLabel("Número de cuotas")).toBeVisible();
 await expect(panel.getByLabel("Distribución de recargo")).toBeVisible();
 await expect(panel.getByLabel("Varias partidas (alternativa al lote individual)")).toBeVisible();
 await expect(panel.getByLabel("Cuotas personalizadas en PEN (opcional)")).toBeVisible();
 await expect(panel.getByLabel("Inspección de calidad")).toBeVisible();
 await panel.getByLabel("Moneda",{exact:true}).selectOption("USD");
 await expect(panel.getByLabel("Tipo de cambio de la fecha")).toBeVisible();
 await panel.getByRole("button",{name:"Estado de cuenta"}).click();
 await expect(panel.getByRole("heading",{name:"Estado de cuenta por proveedor"})).toBeVisible();
 await expect(panel.getByLabel("Fecha de corte")).toBeVisible();
 const download=page.waitForEvent("download");
 await panel.getByRole("button",{name:"Exportar CSV"}).click();
 const csv=await download;assert.match(csv.suggestedFilename(),/Mena_estado_proveedor.*csv/);
 assert.deepEqual(errors,[]);
 console.log("F3-07-R navegador: recepción, partidas, guía, cuotas personalizadas, calidad, USD, fecha de corte y CSV descargado.");
}finally{
 if(browser)await browser.close();
 if(server){server.kill();await closed;}
 rmSync(dir,{recursive:true,force:true,maxRetries:5});
}
