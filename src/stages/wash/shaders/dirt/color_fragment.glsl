#include <color_fragment>
           vec3 dw=pow(abs(normalize(vDirtNormal)),vec3(5.));dw/=max(dot(dw,vec3(1.)),1.e-6);
           float wet=texture2D(uMaskMap,vDirtUV).r;
           float grain=triplanar(uGrungeMap,vDirtLocal*1.43,dw).r;
           float dirt=smoothstep(.10,.49,wet*mix(.46,1.0,grain));
           vec3 dirtColor=triplanar(uDirtMap,vDirtLocal*.9,dw)*mix(.75,1.35,grain);
           diffuseColor.rgb=mix(diffuseColor.rgb,dirtColor,dirt);