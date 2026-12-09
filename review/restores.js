// 恢复是一次整份原子动作，不是逐项交付：这里只登记恢复来源，
// 不进入交付账页，因此不会成为本席的封样实证。
export class RestoreBook {
  constructor(limit = 128) {
    this.limit = limit;
    this.records = [];
    this.nextId = 1;
  }

  add(entry) {
    const record = { id: this.nextId++, ...entry };
    this.records.push(record);
    if (this.records.length > this.limit) this.records.shift();
    return structuredClone(record);
  }

  forSeat(seat, instance) {
    return this.records
      .filter(row => row.seat === seat &&
        (instance === undefined || instance === null || row.instance === instance))
      .map(row => structuredClone(row))
      .reverse();
  }

  all() {
    return this.records.map(row => structuredClone(row)).reverse();
  }
}
