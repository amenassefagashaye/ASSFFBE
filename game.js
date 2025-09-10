// game.js
// POST actions: start, stop, reset, validate
const FIREBASE_DB_URL = process.env.FIREBASE_DB_URL || '';
const FIREBASE_AUTH = process.env.FIREBASE_AUTH || '';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';

function fbUrl(path='') {
  const base = FIREBASE_DB_URL.replace(/\/$/, '');
  return `${base}/${path}.json${FIREBASE_AUTH||''}`;
}

async function getBoard(boardId){
  const r = await fetch(fbUrl(`boards/${boardId}`));
  if(!r.ok) return null;
  return await r.json();
}

async function getCalledNumbers(){
  const r = await fetch(fbUrl('numbers'));
  if(!r.ok) return [];
  const j = await r.json();
  return Array.isArray(j) ? j : (j ? Object.values(j) : []);
}

function checkWinning(boardArray, calledNumbers){
  // boardArray is 25-length array, center allowed as 'FREE'
  // convert to active boolean matrix
  const s = 5;
  // Build 2D matrix row-major
  const rows = [];
  for(let r=0;r<s;r++) rows[r] = boardArray.slice(r*s, r*s+s);
  // helper for cell active
  function active(val){
    if(val === 'FREE') return true;
    return calledNumbers.includes(Number(val));
  }
  // rows
  for(let r=0;r<s;r++){
    if(rows[r].every(cell => active(cell))) return true;
  }
  // cols
  for(let c=0;c<s;c++){
    let ok=true;
    for(let r=0;r<s;r++) if(!active(rows[r][c])) { ok=false; break; }
    if(ok) return true;
  }
  // diag
  let ok1=true, ok2=true;
  for(let i=0;i<s;i++){
    if(!active(rows[i][i])) ok1=false;
    if(!active(rows[i][s-1-i])) ok2=false;
  }
  return ok1 || ok2;
}

module.exports = async (req, res) => {
  try {
    if(req.method !== 'POST') return res.status(405).json({ message: 'Method not allowed' });
    const { action, adminPassword, playerId } = req.body || {};

    if(action === 'start' || action === 'stop' || action === 'reset') {
      if(ADMIN_PASSWORD && adminPassword !== ADMIN_PASSWORD) return res.status(403).json({ message: 'Invalid admin password' });
      await fetch(fbUrl('gameStatus'), { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(action) });
      if(action === 'reset') {
        await fetch(fbUrl('numbers'), { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify([]) });
      }
      return res.status(200).json({ message: `${action} done` });
    }

    if(action === 'validate') {
      if(!playerId) return res.status(400).json({ message: 'playerId required' });
      // fetch player info
      const p = await fetch(fbUrl(`players/${playerId}`));
      if(!p.ok) return res.status(500).json({ message: 'Failed reading player' });
      const pjson = await p.json();
      if(!pjson || !pjson.boardId) return res.status(400).json({ message: 'Player or board not found' });
      const board = await getBoard(pjson.boardId);
      const numbers = await getCalledNumbers();
      const valid = checkWinning(board, numbers);
      if(valid) {
        // record winner (simple)
        const winnerObj = { playerId, name: pjson.name || '', phone: pjson.phone || '', boardId: pjson.boardId, time: Date.now() };
        const wresp = await fetch(fbUrl('winners'), { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(winnerObj) });
        // optionally calculate prize
        const prize = (pjson.payment || 0) * 100; // example formula
        await fetch(fbUrl(`winners/${(await wresp.json()).name}/prize`), { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(prize) }).catch(()=>{});
        // mark game ended
        await fetch(fbUrl('gameStatus'), { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify('ended') });
        return res.status(200).json({ valid: true, prize });
      } else {
        return res.status(200).json({ valid: false, reason: 'No valid pattern yet' });
      }
    }

    res.status(400).json({ message: 'unknown action' });
  } catch(err){
    console.error(err);
    res.status(500).json({ message: err.message || 'server error' });
  }
};
