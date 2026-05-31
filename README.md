# Rain Window Gesture Drawing

웹캠 손 제스처로 비 오는 버스 창문 위의 결로를 닦아내며 그림을 그리는 정적 웹 프로젝트입니다.

## 기능

- MediaPipe Hands CDN 기반 손 추적
- 검지 끝 이동 궤적을 따라 김 서림 레이어 지우기
- Open Palm 제스처로 손바닥 도장처럼 결로 지우기
- 지워진 가장자리에 물방울이 맺혀 흘러내리는 효과
- 시간이 지나면 닦인 자리에 다시 서서히 김이 서리는 복원
- Web Audio API 기반 유리 마찰음 피드백
- 순수 HTML/CSS/JavaScript 구성

## 실행

카메라 권한과 CDN 로드를 안정적으로 쓰려면 로컬 서버를 권장합니다. 별도 패키지 설치 없이 Node.js만 있으면 실행할 수 있습니다.

```powershell
node -e "const http=require('http'),fs=require('fs'),path=require('path');const types={'.html':'text/html','.css':'text/css','.js':'text/javascript'};http.createServer((req,res)=>{const p=path.join(process.cwd(),req.url==='/'?'index.html':req.url);fs.readFile(p,(e,d)=>{if(e){res.writeHead(404);res.end('Not found');return;}res.writeHead(200,{'Content-Type':types[path.extname(p)]||'text/plain'});res.end(d);});}).listen(5500,'127.0.0.1',()=>console.log('http://127.0.0.1:5500'));"
```

그 뒤 브라우저에서 `http://127.0.0.1:5500`을 엽니다.

## 배포

GitHub Pages에 올릴 때는 저장소 루트의 `index.html`을 기준으로 배포하면 됩니다.
