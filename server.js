
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use("/three", express.static("node_modules/three/build"));
app.use(express.static("public"));

const rooms = new Map();
const TOTAL_LAPS = 3;

function createCode() {
  let code;

  do {
    code = Math.random().toString(36).substring(2, 7).toUpperCase();
  } while (rooms.has(code));

  return code;
}

function cleanName(name) {
  return String(name || "Player")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, 16) || "Player";
}

function getPlayers(room) {
  return [...room.players.values()];
}

function leaveRoom(socket) {
  const code = socket.data.roomCode;

  if (!code) return;

  const room = rooms.get(code);

  if (room) {
    room.players.delete(socket.id);

    if (room.players.size === 0) {
      rooms.delete(code);
    } else {
      if (room.host === socket.id) {
        room.host = [...room.players.keys()][0];
      }

      room.raceStarted = false;
      room.winner = null;

      io.to(code).emit("players-update", getPlayers(room));
      io.to(code).emit("opponent-left");
    }
  }

  socket.leave(code);
  socket.data.roomCode = null;
}

io.on("connection", socket => {
  console.log("Player connected:", socket.id);

  socket.on("create-room", (playerName, callback) => {
    const code = createCode();

    const room = {
      host: socket.id,
      players: new Map(),
      raceStarted: false,
      winner: null
    };

    room.players.set(socket.id, {
      id: socket.id,
      name: cleanName(playerName),
      position: { x: 0, z: 0, rotation: 0 },
      laps: 0,
      finished: false
    });

    rooms.set(code, room);

    socket.join(code);
    socket.data.roomCode = code;

    callback({
      success: true,
      code,
      players: getPlayers(room)
    });

    console.log("Room created:", code);
  });

  socket.on("join-room", ({ code, name }, callback) => {
    code = String(code || "").trim().toUpperCase();

    const room = rooms.get(code);

    if (!room) {
      return callback({ success: false, message: "Room not found" });
    }

    if (room.players.size >= 2) {
      return callback({ success: false, message: "Room is full" });
    }

    if (socket.data.roomCode) {
      return callback({ success: false, message: "Already in a room" });
    }

    room.players.set(socket.id, {
      id: socket.id,
      name: cleanName(name),
      position: { x: 0, z: 0, rotation: 0 },
      laps: 0,
      finished: false
    });

    socket.join(code);
    socket.data.roomCode = code;

    io.to(code).emit("players-update", getPlayers(room));

    callback({
      success: true,
      code,
      players: getPlayers(room)
    });
  });

  socket.on("chat-message", message => {
    const code = socket.data.roomCode;
    const room = rooms.get(code);

    if (!room || !room.players.has(socket.id) || room.raceStarted) return;

    const text = String(message || "").trim().slice(0, 200);
    if (!text) return;

    const player = room.players.get(socket.id);

    io.to(code).emit("new-message", {
      name: player.name,
      text,
      time: new Date().toLocaleTimeString()
    });
  });

  socket.on("player-update", data => {
    const code = socket.data.roomCode;
    const room = rooms.get(code);

    if (!room || !room.players.has(socket.id) || !room.raceStarted) return;
    if (!data || typeof data !== "object") return;

    const x = Number(data.x);
    const z = Number(data.z);
    const rotation = Number(data.rotation);

    if (![x, z, rotation].every(Number.isFinite)) return;

    const player = room.players.get(socket.id);

    player.position = {
      x: Math.max(-1000, Math.min(1000, x)),
      z: Math.max(-1000, Math.min(1000, z)),
      rotation
    };

    socket.to(code).emit("opponent-update", {
      id: socket.id,
      data: player.position
    });
  });

  socket.on("lap-complete", () => {
    const code = socket.data.roomCode;
    const room = rooms.get(code);

    if (!room || !room.raceStarted || room.winner) return;

    const player = room.players.get(socket.id);
    if (!player || player.finished) return;

    player.laps += 1;

    io.to(code).emit("lap-update", {
      id: socket.id,
      name: player.name,
      laps: player.laps,
      totalLaps: TOTAL_LAPS
    });

    if (player.laps >= TOTAL_LAPS) {
      player.finished = true;
      room.winner = {
        id: socket.id,
        name: player.name
      };

      room.raceStarted = false;

      io.to(code).emit("race-finished", room.winner);
      console.log("Winner:", player.name, "Room:", code);
    }
  });

  socket.on("start-race", () => {
    const code = socket.data.roomCode;
    const room = rooms.get(code);

    if (!room || room.host !== socket.id) return;
    if (room.players.size !== 2 || room.raceStarted) return;

    room.raceStarted = true;
    room.winner = null;

    room.players.forEach(player => {
      player.laps = 0;
      player.finished = false;
    });

    io.to(code).emit("race-start", {
      totalLaps: TOTAL_LAPS
    });
  });

  socket.on("leave-room", () => {
    leaveRoom(socket);
  });

  socket.on("disconnect", () => {
    leaveRoom(socket);
    console.log("Player disconnected:", socket.id);
  });
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log(`RAXIVO is running on port ${PORT}`);
});
