"use strict";
const fs=require("node:fs"),path=require("node:path");
const root=path.join(__dirname,"..");
function loadCore(html=fs.readFileSync(path.join(root,"index.html"),"utf8")){return new Function(html.split("<script>")[1].split("})();(function mount(C)")[0]+"})();return C;")();}
module.exports={loadCore,root};
