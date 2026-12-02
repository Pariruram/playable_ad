uniform sampler2D mask,coverage;
    void main(){vec2 origin=floor(gl_FragCoord.xy)*float(FACTOR);float total=0.,dirty=0.;
    for(int j=0;j<FACTOR;j++)for(int i=0;i<FACTOR;i++){vec2 uv=(origin+vec2(float(i),float(j))+.5)/float(SIZE);float w=unpack16(texture2D(coverage,uv).rg);total+=w;dirty+=w*texture2D(mask,uv).r;}
    gl_FragColor=vec4(pack16(total/float(FACTOR*FACTOR)),pack16(dirty/float(FACTOR*FACTOR)));}