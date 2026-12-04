import sys,html,re
s=open(sys.argv[1],encoding='utf-8',errors='replace').read()
s=re.sub(r'(?is)<(script|style)[^>]*>.*?</\1>','',s)
s=re.sub(r'(?i)<br\s*/?>|</(p|div|li|h[1-6]|tr|pre|dt|dd|table)>','\n',s)
s=re.sub(r'<[^>]+>','',s)
s=html.unescape(s)
lines=[re.sub(r'[ \t]+',' ',l).strip() for l in s.splitlines()]
out=[l for l in lines if l]
open(sys.argv[2],'w',encoding='utf-8',newline='\n').write('\n'.join(out)+'\n')
