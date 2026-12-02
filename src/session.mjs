// Independent prototype; no BMW interfaces or upstream code included.
// A future trusted vehicle adapter must provide fresh verified state.
export class Session {
  #state = 'unknown'; #observed = -Infinity; #active = false; #controller;
  #clock; #maxAge;
  constructor({clock=()=>performance.now(), maxAgeMs=1000}={}) {
    this.#clock=clock; this.#maxAge=maxAgeMs;
  }
  observe(state) {
    this.#state=['parked','moving','sleep'].includes(state)?state:'unknown';
    this.#observed=this.#clock();
    if(this.#state!=='parked') this.stop();
  }
  get canPlay() {
    const age=this.#clock()-this.#observed;
    return this.#state==='parked' && age>=0 && age<=this.#maxAge;
  }
  get active() { this.tick(); return this.#active; }
  start() {
    if(!this.canPlay) { this.stop(); throw new Error('Verified parked state required'); }
    this.stop(); this.#controller=new AbortController(); this.#active=true;
    return this.#controller.signal;
  }
  tick() { if(!this.canPlay) this.stop(); }
  stop() { this.#controller?.abort(); this.#controller=undefined; this.#active=false; }
}
