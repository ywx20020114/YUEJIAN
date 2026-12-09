/** @type {import('next').NextConfig} */
const nextConfig = {
  // 启用 standalone 输出，方便 Docker / Sealos / Zeabur 等国内容器平台 0 配置部署
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
