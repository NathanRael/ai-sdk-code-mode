export interface Trace {
  host: {name:string; input:unknown; result:unknown; bytes:number}[];
  programs: {js:string; output:unknown; error:boolean}[];
  finalText?:string;
  finishReason?:string;
}
export const newTrace = (): Trace => ({host:[],programs:[]});
