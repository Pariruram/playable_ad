uniform sampler2D uDirtMap,uGrungeMap,uMaskMap;uniform float uDirtRoughness;varying vec3 vDirtLocal,vDirtNormal;varying vec2 vDirtUV;
       vec3 triplanar(sampler2D map,vec3 p,vec3 w){return texture2D(map,p.zy).rgb*w.x+texture2D(map,p.xz).rgb*w.y+texture2D(map,p.xy).rgb*w.z;}
      