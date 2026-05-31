Vercel 배포 방법

1) 이 ZIP 압축을 풉니다.
2) GitHub에 새 저장소를 만들고 압축 푼 파일 전체를 업로드합니다.
3) Vercel 가입 후 Add New Project → GitHub 저장소 Import.
4) Framework Preset은 Other / Build Command 비움 / Output Directory 비움으로 둡니다.
5) Deploy 누릅니다.
6) 배포 후 https://주소.vercel.app/diagnostic.html 먼저 확인합니다.

중요:
- Netlify용 netlify/functions가 아니라 Vercel용 api/news.js, api/price.js 구조입니다.
- 앱 내부 호출 주소는 /api/news, /api/price 입니다.
