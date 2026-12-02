
vec2 pack16(float x){float q=floor(clamp(x,0.,1.)*65535.+.5);return vec2(floor(q/256.),mod(q,256.))/255.;}
float unpack16(vec2 x){return dot(x,vec2(65280.,255.))/65535.;}
