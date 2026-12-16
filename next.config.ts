import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 플래너 앱은 public/planner/의 정적 웹앱이다. 첫 주소로 들어오면 앱으로 보낸다.
  // (앱 안의 상대 경로가 /planner/ 기준으로 풀리도록 rewrite가 아니라 redirect를 쓴다)
  async redirects() {
    return [
      { source: "/", destination: "/planner/index.html", permanent: false },
      { source: "/planner", destination: "/planner/index.html", permanent: false },
    ];
  },
};

export default nextConfig;
