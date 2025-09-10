// register.js
// POST { name, phone, payment, desiredBoard }
// Creates a player record in Firebase and triggers board creation (if needed)
const FIREBASE_DB_URL = process.env.FIREBASE_DB_URL || '';
const FIREBASE_AUTH = process.env.FIREBASE_AUTH || '';

function fbUrl(path='') {
  const base = FIREBASE_DB_URL.replace(/\/$/, '');
  return `${base}/${path}.json${FIREBASE_AUTH||''}`;
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ message: 'Method not allowed' });
  try {
    const { name, phone, payment, desiredBoard } = req.body || {};
    if(!name || !phone || !payment) return res.status(400).json({ message: 'Missing fields' });

    // create player entry
    const player = {
      name, phone, payment: Number(payment), createdAt: Date.now(), boardId: null, active: false
    };

    // push to /players
    const pResp = await fetch(fbUrl('players'), {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify(player)
    });
    const pJson = await pResp.json();
    if(!pResp.ok) throw new Error('Firebase players push failed');

    const playerId = pJson.name; // Firebase returns { name: "-Mxxx" }

    // request board generation from board API
    const boardRes = await fetch(`${process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : ''}/api/board`, {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({ playerId, desiredBoard })
    }).catch(()=>null);

    // If board API in same deployment fails (e.g. during local), just set boardId to desiredBoard or null
    let boardId = null;
    if(boardRes && boardRes.ok) {
      const b = await boardRes.json();
      boardId = b.boardId;
    } else {
      boardId = desiredBoard || `board-${Math.floor(Math.random()*1000000)}`;
      // store minimal board assignment
      await fetch(fbUrl(`players/${playerId}/boardId`), { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(boardId) });
    }

    // write back player info (boardId)
    await fetch(fbUrl(`players/${playerId}/boardId`), {
      method: 'PUT', headers: {'Content-Type':'application/json'}, body: JSON.stringify(boardId)
    });

    // send response with player id and assigned board
    res.status(200).json({ message: 'registered', player: { id: playerId, name, phone, payment, boardId } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.message || 'server error' });
  }
};
