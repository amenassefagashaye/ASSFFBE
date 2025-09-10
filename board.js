// board.js
// POST { playerId, desiredBoard }
// GET ?boardId=xxx  -> returns board data
const FIREBASE_DB_URL = process.env.FIREBASE_DB_URL || '';
const FIREBASE_AUTH = process.env.FIREBASE_AUTH || '';

function fbUrl(path='') {
  const base = FIREBASE_DB_URL.replace(/\/$/, '');
  return `${base}/${path}.json${FIREBASE_AUTH||''}`;
}

function generateBingoBoard() {
  const ranges = { B:[1,15], I:[16,30], N:[31,45], G:[46,60], O:[61,75] };
  const cols = ['B','I','N','G','O'];
  const board = [];
  for(let c=0;c<5;c++){
    const [min,max] = ranges[cols[c]];
    const nums = [];
    while(nums.length < 5) {
      const n = Math.floor(Math.random()*(max-min+1)) + min;
      if(!nums.includes(n)) nums.push(n);
    }
    nums.forEach(n => board.push(n));
  }
  // board is column-major above; convert to row-major 25 array:
  // build rows from columns
  const rows = [];
  for(let r=0;r<5;r++){
    for(let c=0;c<5;c++){
      rows.push(board[c*5 + r]);
    }
  }
  // ensure center free marker
  rows[12] = 'FREE';
  return rows;
}

module.exports = async (req, res) => {
  try {
    if(req.method === 'GET') {
      const { boardId } = req.query || {};
      if(!boardId) return res.status(400).json({ message: 'boardId required' });
      const bResp = await fetch(fbUrl(`boards/${boardId}`));
      const bJson = await bResp.json();
      if(!bResp.ok) return res.status(500).json({ message: 'Failed fetching board' });
      return res.status(200).json({ board: bJson });
    }

    if(req.method === 'POST') {
      const { playerId, desiredBoard } = req.body || {};
      // create/generate a board id
      const boardId = desiredBoard || `board-${Date.now()}-${Math.floor(Math.random()*9999)}`;
      const board = generateBingoBoard();

      // save board to /boards/{boardId}
      const putResp = await fetch(fbUrl(`boards/${boardId}`), {
        method: 'PUT', headers: {'Content-Type':'application/json'}, body: JSON.stringify(board)
      });
      if(!putResp.ok) {
        const err=await putResp.text(); console.error('put board err', err);
        return res.status(500).json({ message: 'Failed to create board' });
      }

      // set player's boardId and active=false
      if(playerId) {
        await fetch(fbUrl(`players/${playerId}/boardId`), { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(boardId) });
        await fetch(fbUrl(`players/${playerId}/active`), { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(false) });
      }

      return res.status(200).json({ boardId, board });
    }

    res.status(405).json({ message: 'Method not allowed' });
  } catch(err) {
    console.error(err);
    res.status(500).json({ message: err.message || 'server error' });
  }
};
