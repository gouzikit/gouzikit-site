# gouzikit.com

`gouzikit.com` 静态源码：AI 模型真任务实测榜单、额度与降智观察、开源工具箱与工程实战路线。

## 数据更新方式

所有榜单、观察项、开源项目与实战路线均存放在 `data/site-data.json`。每次完成新模型实测后，直接修改该文件并推送到 GitHub `main` 分支，Cloudflare Pages 会自动完成更新。

## 本地预览

```bash
npx serve .
# 或
python -m http.server 8787
```

## 部署到 Cloudflare Pages

- Build command：留空（纯静态零构建）
- Build output directory：`.`
- 绑定自定义域名：`gouzikit.com` 与 `www.gouzikit.com`
