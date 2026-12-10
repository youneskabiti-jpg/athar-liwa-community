import QRCode from './vendor/qrcode/index.js';
import correction from './vendor/qrcode/QRErrorCorrectLevel.js';
export function qrSvg(value){
 const qr=new QRCode(-1,correction.M);qr.addData(value);qr.make();
 const n=qr.getModuleCount();let pixels='';
 for(let row=0;row<n;row++)for(let col=0;col<n;col++)if(qr.isDark(row,col))pixels+='M'+(4+col)+' '+(4+row)+'h1v1h-1z';
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+(n+8)+' '+(n+8)+'" width="256" height="256" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path fill="#101b16" d="'+pixels+'"/></svg>';
}
