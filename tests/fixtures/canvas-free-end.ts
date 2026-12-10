import {canvasConnectorLabelCases} from './canvas-connector-label.ts';
/** Original literal geometry comes from the shared connector fixture; only topology differs. */
export function canvasFreeEndCases(){
 const pages=canvasConnectorLabelCases();
 for(const page of pages){
  page.widgets.find(w=>w.id==='label-straight')!.connection!.end={};
  page.widgets.find(w=>w.id==='label-elbow')!.connection!.end={};
  page.widgets.find(w=>w.id==='label-group')!.children!.find(w=>w.id==='label-inner')!.connection!.end={};
 }
 return pages;
}
