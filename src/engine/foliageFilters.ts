/** Texture Maker's WebGL and canvas paths both use straight alpha. */
export const foliageShader = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform int u_radius;
uniform bool u_outline;
void main(){
  ivec2 hi = textureSize(u_in,0)-1;
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 original = texelFetch(u_in,p,0);
  outColor = original;
  if (u_outline) {
    vec4 sum = vec4(0.);
    float total = 0.;
    for (int j=-u_radius;j<=u_radius;j++) for (int i=-u_radius;i<=u_radius;i++) {
      vec4 c = texelFetch(u_in,clamp(p+ivec2(i,j),ivec2(0),hi),0);
      float w = float((u_radius+1-abs(i))*(u_radius+1-abs(j)));
      sum += vec4(c.rgb*c.a,c.a)*w;
      total += w;
    }
    outColor.a = smoothstep(0.32,0.68,sum.a/total);
    if (original.a<0.5 && sum.a>0.) outColor.rgb = sum.rgb/sum.a;
    return;
  }
  // Kuwahara: take the mean of the least variable of four quadrants.
  if (original.a<=0.) return;
  float best = 1e20;
  for (int q=0;q<4;q++) {
    vec3 sum=vec3(0.), squares=vec3(0.);
    float n=0.;
    for (int j=0;j<=u_radius;j++) for (int i=0;i<=u_radius;i++) {
      ivec2 delta=ivec2(q%2==0 ? -i:i, q<2 ? j:-j);
      vec4 c=texelFetch(u_in,clamp(p+delta,ivec2(0),hi),0);
      n+=c.a;
      sum+=c.a*c.rgb;
      squares+=c.a*c.rgb*c.rgb;
    }
    if(n<=0.) continue;
    vec3 avg=sum/n;
    float score=dot(max(vec3(0.),squares/n-avg*avg),vec3(1.))+0.001/n;
    if(score<best){ best=score; outColor.rgb=avg; }
  }
}`;

export function foliageFilter(src: Float32Array, out: Float32Array, size: number, radius: number, outline: boolean) {
  const edge = (n: number) => Math.min(size-1,Math.max(0,n));
  out.set(src);
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const p = (y*size+x)*4;
    if (!outline && !src[p+3]) continue;
    let best = Infinity;
    for (let q=0; q<(outline ? 1 : 4); q++) {
      let r=0, g=0, b=0, sq=0, n=0, total=0;
      const start = outline ? -radius : 0;
      for (let j=start; j<=radius; j++) for (let i=start; i<=radius; i++) {
        const k = (edge(y+(q<2 ? -j:j))*size + edge(x+(q%2 ? i:-i)))*4;
        const w = outline ? (radius+1-Math.abs(i))*(radius+1-Math.abs(j)) : 1;
        const a = src[k+3]*w;
        total+=w;
        n+=a;
        r+=src[k]*a;
        g+=src[k+1]*a;
        b+=src[k+2]*a;
        sq+=(src[k]**2+src[k+1]**2+src[k+2]**2)*a;
      }
      if (outline) {
        const t = Math.max(0,Math.min(1,(n/total-0.32)/0.36));
        out[p+3] = t*t*(3-2*t);
        if (src[p+3]>=0.5) continue;
      }
      if (!n) continue;
      const score = Math.max(0,sq/n-(r*r+g*g+b*b)/(n*n))+0.001/n;
      if (score<best) {
        best=score;
        out[p]=r/n;
        out[p+1]=g/n;
        out[p+2]=b/n;
      }
    }
  }
}
