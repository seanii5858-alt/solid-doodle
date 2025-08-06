import React, { useState, useEffect, useRef } from "react";
import {
  Box,
  Button,
  TextField,
  Typography,
  Snackbar,
  Alert,
  Paper,
  AppBar,
  Toolbar,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  List,
  ListItem,
  ListItemText,
} from "@mui/material";

// Firebase import
import { initializeApp } from "firebase/app";
import { getDatabase, ref, set, onValue, update } from "firebase/database";

// Firebase 설정
const firebaseConfig = {
  apiKey: "AIzaSyDIgSbC8Gqz-yUB6c3p6GdvPMBq1ZjjGdc",
  authDomain: "appp-69822.firebaseapp.com",
  databaseURL: "https://appp-69822-default-rtdb.firebaseio.com",
  projectId: "appp-69822",
  storageBucket: "appp-69822.firebasestorage.app",
  messagingSenderId: "461280403513",
  appId: "1:461280403513:web:0be884d19998eb682aade8",
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

// 거리 계산 함수 (두 위경도 간 미터 단위 거리)
function getDistance(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (v) => (v * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lng2 - lng1);
  const lat1R = toRad(lat1),
    lat2R = toRad(lat2);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1R) * Math.cos(lat2R) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default function App() {
  // --- 상태들 ---
  const [roomCode, setRoomCode] = useState("");
  const [nickname, setNickname] = useState("");
  const [myId, setMyId] = useState("");
  const [entered, setEntered] = useState(false);
  const [players, setPlayers] = useState([]);
  const [points, setPoints] = useState([]);
  const [timer, setTimer] = useState(0); // 초 단위
  const [timerRunning, setTimerRunning] = useState(false);
  const [scoreboardOpen, setScoreboardOpen] = useState(false);
  const [alert, setAlert] = useState({ open: false, message: "", severity: "info" });

  // 브이월드 지도 참조
  const mapRef = useRef(null);
  const markersRef = useRef([]);

  // 방장 여부 체크
  const [isHost, setIsHost] = useState(false);

  // --- 입장 핸들러 ---
  function enterRoom() {
    if (!roomCode || !nickname) {
      alert("닉네임과 방 코드를 입력하세요.");
      return;
    }
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    setMyId(id);
    setEntered(true);
    setIsHost(true); // 방장은 입장 시 자동 설정
  }

  // --- 지도 초기화 및 마커 업데이트 ---
  useEffect(() => {
    if (!window.vworld) return;

    if (mapRef.current && !mapRef.current.map) {
      mapRef.current.map = new window.vworld.Map(mapRef.current, {
        basemapType: "BASE",
        center: [126.978, 37.5665], // 서울 중심 좌표 (경도, 위도 순)
        zoom: 13,
      });
    }

    // 기존 마커 제거
    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = [];

    if (!mapRef.current.map) return;

    // 플레이어 마커 생성
    players.forEach((player) => {
      if (!player.lat || !player.lng) return;

      const marker = new window.vworld.Marker({
        position: [player.lng, player.lat],
        map: mapRef.current.map,
        title: `${player.nickname} (${player.role})${player.caught ? " - 잡힘" : ""}`,
        icon:
          player.id === myId
            ? "https://maps.google.com/mapfiles/ms/icons/blue-dot.png"
            : player.role === "catcher"
            ? "https://maps.google.com/mapfiles/ms/icons/red-dot.png"
            : "https://maps.google.com/mapfiles/ms/icons/green-dot.png",
      });
      markersRef.current.push(marker);
    });

    // 포인트 마커 생성
    points.forEach((point) => {
      const marker = new window.vworld.Marker({
        position: [point.lng, point.lat],
        map: mapRef.current.map,
        title: "포인트",
        icon: "https://maps.google.com/mapfiles/ms/icons/yellow-dot.png",
      });
      markersRef.current.push(marker);
    });
  }, [players, points, myId]);

  // --- Firebase 실시간 동기화 ---
  useEffect(() => {
    if (!entered) return;
    const roomRef = ref(db, `rooms/${roomCode}`);

    // 플레이어 목록 동기화
    const playersRef = ref(db, `rooms/${roomCode}/players`);
    onValue(playersRef, (snapshot) => {
      const val = snapshot.val() || {};
      setPlayers(Object.values(val));
    });

    // 포인트 목록 동기화
    const pointsRef = ref(db, `rooms/${roomCode}/points`);
    onValue(pointsRef, (snapshot) => {
      const val = snapshot.val() || [];
      setPoints(val);
    });

    // 타이머 동기화
    const timerRef = ref(db, `rooms/${roomCode}/timer`);
    onValue(timerRef, (snapshot) => {
      const val = snapshot.val() || { time: 0, running: false };
      setTimer(val.time);
      setTimerRunning(val.running);
    });
  }, [entered, roomCode]);

  // --- 내 위치 실시간 업데이트 (모바일 GPS 사용 예시) ---
  useEffect(() => {
    if (!entered) return;
    if (!navigator.geolocation) {
      setAlert({ open: true, message: "GPS를 지원하지 않는 기기입니다.", severity: "error" });
      return;
    }

    const geoId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        // Firebase에 내 위치 저장
        update(ref(db, `rooms/${roomCode}/players/${myId}`), {
          id: myId,
          nickname,
          lat: latitude,
          lng: longitude,
          role: players.find((p) => p.id === myId)?.role || "runner",
          score: players.find((p) => p.id === myId)?.score || 0,
          caught: players.find((p) => p.id === myId)?.caught || false,
        });
      },
      (err) => {
        setAlert({ open: true, message: "위치 정보를 가져올 수 없습니다.", severity: "error" });
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );

    return () => navigator.geolocation.clearWatch(geoId);
  }, [entered, myId, nickname, roomCode, players]);

  // --- 점수판 열기 닫기 ---
  const openScoreboard = () => setScoreboardOpen(true);
  const closeScoreboard = () => setScoreboardOpen(false);

  // --- 타이머 시작/중지/리셋 ---
  const startTimer = () => {
    if (!isHost) {
      setAlert({ open: true, message: "방장만 타이머를 조작할 수 있습니다.", severity: "warning" });
      return;
    }
    setTimerRunning(true);
    update(ref(db, `rooms/${roomCode}/timer`), { running: true, time: timer });
  };

  const stopTimer = () => {
    if (!isHost) {
      setAlert({ open: true, message: "방장만 타이머를 조작할 수 있습니다.", severity: "warning" });
      return;
    }
    setTimerRunning(false);
    update(ref(db, `rooms/${roomCode}/timer`), { running: false, time: timer });
  };

  const resetTimer = () => {
    if (!isHost) {
      setAlert({ open: true, message: "방장만 타이머를 조작할 수 있습니다.", severity: "warning" });
      return;
    }
    setTimer(0);
    update(ref(db, `rooms/${roomCode}/timer`), { running: false, time: 0 });
  };

  // 타이머 카운트다운 효과 (1초마다)
  useEffect(() => {
    if (!timerRunning) return;
    if (timer >= 3600) {
      // 최대 1시간 제한
      setTimerRunning(false);
      update(ref(db, `rooms/${roomCode}/timer`), { running: false, time: timer });
      setAlert({ open: true, message: "1시간이 경과하여 타이머가 중지되었습니다.", severity: "info" });
      return;
    }
    const interval = setInterval(() => {
      setTimer((t) => {
        const newT = t + 1;
        update(ref(db, `rooms/${roomCode}/timer`), { running: true, time: newT });
        return newT;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [timerRunning, timer, roomCode]);

  // --- 게임 주요 로직 (잡힘, 점수 계산, 포인트 도착) ---
  useEffect(() => {
    if (!entered) return;

    players.forEach((player) => {
      if (player.caught) return; // 이미 잡힌 플레이어는 패스

      if (player.role === "runner") {
        // 도망자는 술래와 거리 확인
        const catcher = players.find((p) => p.role === "catcher" && !p.caught);
        if (!catcher) return;

        const dist = getDistance(player.lat, player.lng, catcher.lat, catcher.lng);
        if (dist <= 30) {
          // 잡힘 처리 - 점수 차감/증가 및 상태 변경
          update(ref(db, `rooms/${roomCode}/players/${player.id}`), {
            caught: true,
            score: (player.score || 0) - 10,
          });
          update(ref(db, `rooms/${roomCode}/players/${catcher.id}`), {
            score: (catcher.score || 0) + 10,
          });
          setAlert({ open: true, message: `${player.nickname}님이 잡혔습니다! 술래가 10점 획득`, severity: "warning" });
        } else {
          // 포인트 도착 체크
          points.forEach((point, idx) => {
            const distToPoint = getDistance(player.lat, player.lng, point.lat, point.lng);
            if (distToPoint <= 15 && !point.claimedBy?.includes(player.id)) {
              // 점수 추가, 포인트 claimed 처리
              update(ref(db, `rooms/${roomCode}/players/${player.id}`), {
                score: (player.score || 0) + 10,
              });
              // 포인트에 claim자 추가 (중복 점수 방지)
              const newClaimed = point.claimedBy ? [...point.claimedBy, player.id] : [player.id];
              update(ref(db, `rooms/${roomCode}/points/${idx}`), {
                ...point,
                claimedBy: newClaimed,
              });
              setAlert({ open: true, message: `${player.nickname}님이 포인트 도착! 10점 획득`, severity: "success" });
            }
          });
        }
      }
    });
  }, [players, points, entered, roomCode]);

  // --- 방 생성 (방장은 최초 입장 시 데이터 초기화) ---
  useEffect(() => {
    if (entered && isHost) {
      set(ref(db, `rooms/${roomCode}`), {
        timer: { time: 0, running: false },
        points: [
          { lat: 37.565, lng: 126.976, claimedBy: [] },
          { lat: 37.567, lng: 126.980, claimedBy: [] },
        ],
        players: {
          [myId]: {
            id: myId,
            nickname,
            lat: null,
            lng: null,
            role: "runner",
            score: 0,
            caught: false,
          },
        },
      });
    }
  }, [entered, isHost, roomCode, myId, nickname]);

  // --- UI 렌더링 ---
  if (!entered) {
    return (
      <Box sx={{ p: 2 }}>
        <Typography variant="h4">GPS 술래잡기 입장</Typography>
        <TextField
          label="닉네임"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          fullWidth
          margin="normal"
        />
        <TextField
          label="방 코드"
          value={roomCode}
          onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
          fullWidth
          margin="normal"
          helperText="방 코드를 입력하세요 (예: ABC123)"
        />
        <Button variant="contained" fullWidth onClick={enterRoom}>
          입장 및 방 생성
        </Button>
      </Box>
    );
  }

  return (
    <Box sx={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      <AppBar position="static">
        <Toolbar>
          <Typography sx={{ flexGrow: 1 }} variant="h6">
            GPS 술래잡기
          </Typography>
          <Button color="inherit" onClick={openScoreboard}>
            점수판 보기
          </Button>
          {isHost && !timerRunning && (
            <Button color="inherit" onClick={startTimer}>
              타이머 시작
            </Button>
          )}
          {isHost && timerRunning && (
            <Button color="inherit" onClick={stopTimer}>
              타이머 정지
            </Button>
          )}
          {isHost && (
            <Button color="inherit" onClick={resetTimer}>
              타이머 초기화
            </Button>
          )}
          <Typography sx={{ ml: 2 }}>
            시간: {Math.floor(timer / 60)
              .toString()
              .padStart(2, "0")}
            :
            {(timer % 60).toString().padStart(2, "0")}
          </Typography>
        </Toolbar>
      </AppBar>

      <Box
        sx={{
          flexGrow: 1,
          position: "relative",
        }}
      >
        <div
          ref={mapRef}
          style={{ width: "100%", height: "calc(100vh - 112px)" }}
        />
      </Box>

      {/* 점수판 모달 */}
      <Dialog open={scoreboardOpen} onClose={closeScoreboard}>
        <DialogTitle>점수판</DialogTitle>
        <DialogContent>
          <List>
            {players.map((p) => (
              <ListItem key={p.id} selected={p.id === myId}>
                <ListItemText
                  primary={`${p.nickname} (${p.role})`}
                  secondary={`점수: ${p.score || 0} ${p.caught ? " (잡힘)" : ""}`}
                />
              </ListItem>
            ))}
          </List>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeScoreboard}>닫기</Button>
        </DialogActions>
      </Dialog>

      {/* 알림 스낵바 */}
      <Snackbar
        open={alert.open}
        autoHideDuration={4000}
        onClose={() => setAlert({ ...alert, open: false })}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <Alert
          onClose={() => setAlert({ ...alert, open: false })}
          severity={alert.severity}
          sx={{ width: "100%" }}
        >
          {alert.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
