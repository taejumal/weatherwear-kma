# 오늘 뭐 입지?

기상청 실황과 에어코리아 측정값, 개인 옷장을 바탕으로 겉옷·우산·마스크를 추천하는 웹 서비스입니다.

## 구조

```
브라우저 ──> Node.js 서버(server.js) ──> 기상청 / 에어코리아 (실패하면 Open-Meteo)
   └──────> OpenStreetMap Nominatim (지역명 검색)
```

- 인증키는 서버의 `.env`에만 두며 브라우저와 GitHub에 올라가지 않습니다.
- 응답을 10분 동안 저장해 API 호출 횟수를 줄입니다.
- 체감온도는 실황의 기온·습도·풍속으로 기상청 산출식에 따라 계산합니다.
- 화면에 실제로 사용한 데이터 출처와 시각을 표시합니다.

## 필요한 활용신청 (공공데이터포털)

1. 기상청_단기예보 조회서비스
2. 한국환경공단_에어코리아_대기오염정보
3. 한국환경공단_에어코리아_측정소정보

## 실행

Node.js 18 이상이 필요하며 설치할 패키지는 없습니다.

```bash
cp .env.example .env   # .env에 서비스별 일반 인증키 입력
npm test
npm start              # http://localhost:3000
```

화면의 안내가 "Open-Meteo 예측"이면 서버 로그의 "대체 데이터 사용" 원인을 확인하세요.

## AWS EC2 배포 (Ubuntu)

1. EC2 인스턴스를 만들고 보안 그룹에서 TCP 80(전체), 22(내 IP)를 엽니다.
2. Node.js 18 이상과 git을 설치합니다.
3. `git clone <저장소 주소> ~/weatherwear` 후 `~/weatherwear/.env`를 만들고 `PORT=80`으로 설정합니다.
4. SSH를 끊거나 재부팅해도 계속 실행되도록 서비스로 등록합니다.

```bash
sudo tee /etc/systemd/system/weatherwear.service <<UNIT
[Unit]
Description=weatherwear
After=network-online.target

[Service]
User=$USER
WorkingDirectory=$HOME/weatherwear
ExecStart=$(command -v node) server.js
Restart=always
AmbientCapabilities=CAP_NET_BIND_SERVICE

[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload
sudo systemctl enable --now weatherwear
sudo journalctl -u weatherwear -n 20
```

5. 휴대폰 데이터 등 다른 네트워크에서 `http://<퍼블릭 IP>` 접속을 확인합니다.

평가 기간에는 인스턴스를 중지하지 마세요(중지 후 다시 켜면 퍼블릭 IP가 바뀔 수 있습니다). 요금은 AWS 콘솔에서 확인하세요.
