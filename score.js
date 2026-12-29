// 五局资格锁定。其他计分项按终局桌面计算。
export function standings(players) {
  const rows = players.map(p => {
    const friends = p.tables.reduce((sum, t) => sum + t.friends.length, 0)
    return { id:p.id, five:p.five, fame:p.fame, tables:p.tables.length,
      built:p.built, friends, score:friends+p.fame }
  })
  const special = rows.some(p=>p.five)
  const compare = (a,b) => (special
    ? Number(b.five)-Number(a.five) || b.fame-a.fame || b.friends-a.friends
    : b.score-a.score) || b.built-a.built
  rows.sort(compare)
  for (const p of rows) p.win = compare(p, rows[0]) === 0
  return rows
}

// 沿座次补到起始玩家之前，起始玩家触发时其余人各补一次。
export function finalSeats(count, start, trigger) {
  const order = []
  for(let i=(trigger+1)%count; i!==start && i!==trigger; i=(i+1)%count) order.push(i)
  return order
}
