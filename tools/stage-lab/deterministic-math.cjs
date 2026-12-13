"use strict";
// Shared, explicitly ordered binary64 arithmetic for the Lab core only.
// No platform-dependent transcendental approximations in collision/steering paths.
function deterministicMath(native){
 const PI=3.141592653589793,half=PI/2,tau=2*PI,quarter=PI/4;
 const abs=native.abs,sqrt=native.sqrt;
 function sin(x){if(!Number.isFinite(x))return NaN;x%=tau;if(x>PI)x-=tau;if(x< -PI)x+=tau;if(x>half)x=PI-x;if(x< -half)x=-PI-x;const z=x*x;return x*(1+z*(-1/6+z*(1/120+z*(-1/5040+z*(1/362880+z*(-1/39916800+z*(1/6227020800+z*(-1/1307674368000+z*(1/355687428096000+z*(-1/121645100408832000))))))))));}
 function cos(x){return sin(x+half);}
 function atan(x){if(Number.isNaN(x))return NaN;const neg=x<0;let a=abs(x),base=0,sign=1;if(a>1){a=1/a;base=half;sign=-1;}if(a>.41421356237309503){a=(a-1)/(a+1);base+=sign*quarter;}const z=a*a;let p=0;for(let n=21;n>=0;n--)p=(n%2?-1:1)/(2*n+1)+z*p;const v=base+sign*a*p;return neg?-v:v;}
 function atan2(y,x){if(Number.isNaN(x)||Number.isNaN(y))return NaN;if(!Number.isFinite(x)&&!Number.isFinite(y))return (y<0?-1:1)*(x<0?3*quarter:quarter);if(x>0)return atan(y/x);if(x<0||Object.is(x,-0))return (y<0||Object.is(y,-0)?-PI:PI)+atan(y/x||0);if(y!==0)return y<0?-half:half;return y;}
 function asin(x){if(abs(x)>1)return NaN;return atan2(x,sqrt((1-x)*(1+x)));}
 function hypot(...v){let m=0;for(const x of v){if(abs(x)===Infinity)return Infinity;m=native.max(m,abs(x));}if(!m||Number.isNaN(m))return m;let s=0;for(const x of v){const q=x/m;s+=q*q;}return m*sqrt(s);}
 const math=Object.create(native);for(const [k,v] of Object.entries({sin,cos,atan,atan2,asin,hypot}))Object.defineProperty(math,k,{value:v});return Object.freeze(math);
}
module.exports={deterministicMath};
