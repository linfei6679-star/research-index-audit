#!/usr/bin/env node
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const normalized = value => value.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu, ' ');
function compare(a,b){ return a<b?-1:a>b?1:0; }
function sourceKey(value) {
  const u = new URL(value);
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) throw new Error('来源必须是无登录信息的 HTTP(S) 链接');
  return u.href; // 保留页锚及参数：同一文档的不同页不是同一证据。
}
export function audit(rows, query='') {
  if (!Array.isArray(rows)) throw new Error('输入须是 JSON 数组');
  if (typeof query !== 'string') throw new Error('搜索词须为字符串');
  const ids = new Map(), sources = new Map(), index = [];
  for (const [i, row] of rows.entries()) {
    if (!row || ['id','title','source'].some(k => typeof row[k]!=='string' || !row[k].trim())) {
      throw new Error('第 '+(i+1)+' 行缺少 id、title 或 source');
    }
    const id=row.id.trim();
    let source;
    try { source=sourceKey(row.source.trim()); } catch (error) { throw new Error('第 '+(i+1)+' 行：'+error.message); }
    const clean={id,title:row.title.trim(),source};
    index.push(clean);
    for (const [map,k] of [[ids,id],[sources,source]]) map.set(k,[...(map.get(k)??[]),clean]);
  }
  const order=(a,b)=>compare(a.id,b.id)||compare(a.source,b.source)||compare(a.title,b.title);
  const group=map=>[...map.entries()].filter(([,v])=>v.length>1).sort(([a],[b])=>compare(a,b))
    .map(([key, records])=>({key,records:records.sort(order)}));
  const terms=normalized(query).split(' ').filter(Boolean);
  return {
    repeatedIds:group(ids),
    sharedSources:group(sources),
    matches:index.sort(order).filter(row=>terms.every(term=>normalized(row.id+' '+row.title+' '+row.source).includes(term)))
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [file,query='',...extra]=process.argv.slice(2);
    if (!file || extra.length) throw new Error('用法：node audit.mjs <资料.json> [搜索词]');
    const result=audit(JSON.parse(await readFile(file,'utf8')),query);
    console.log(JSON.stringify(result,null,2));
    if (result.repeatedIds.length) process.exitCode=2;
  } catch (error) {
    console.error(error.message); process.exitCode=1;
  }
}
