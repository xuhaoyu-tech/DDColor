# DDColor 逐帧上色实验

本实验使用论文作者发布的 DDColor-Tiny 权重，在 CPU 上进行前向推理。没有重新训练，也没有做运动补偿、帧间色彩平滑或手工调色。论文原方法处理单张图片，将它用于视频逐帧上色是本页的补充实验。

## 数据准备

创建独立目录 data，以下相对路径均以 data 为基准。将脚本所在文件夹命名为 experiment，与 data 放在同一层。运行时会另建同级 dist 文件夹。如果要换输出路径，设置 DD_WEB 环境变量。请留出约 3 GB 的工作空间。

1. 创建带 Python 3.13 的独立虚拟环境，安装依赖，参考命令为 `python -m pip install -r ../experiment/requirements.txt`。
2. 从 [作者的权重页](https://huggingface.co/piddnad/DDColor-models/blob/main/ddcolor_paper_tiny.pth) 取得 `ddcolor_paper_tiny.pth` 放在 data 下。脚本会校验文件摘要。
3. 在 data/photos 下准备六段原片。见随附 sources.csv 中的 Mixkit 详情页，使用 1280 × 720 的 MP4，以编号命名，例如 `photos/4649.mp4`。表中列出采样起点和本次文件哈希。请遵守 [素材许可](https://mixkit.co/license/)。原片归各自权利人所有。网页只打包实验使用的短片和处理结果。
4. 在 data 中按顺序运行以下命令。Windows 环境可在 PowerShell 运行。

```sh
python -B ../experiment/infer.py
python -B ../experiment/pack.py --replace
python -B ../experiment/reel.py
```

infer.py 按 15 fps 选取最接近采样时间的 75 帧，输出 PNG、统计量与第一帧的特征张量到 frames 子目录。再次运行会复用已经存在的 PNG。如果更换输入或权重，请选用空的数据目录。pack.py 创建视频、WebP 首帧、热图、CSV 和 measurements.js。reel.py 导出 30 秒无声演示视频，默认使用 Windows 字体微软雅黑粗体和 Segoe UI Bold，在其他环境可用 DD_FONT 和 DD_LATIN 指定相应的中英文字体文件。视频中的字号、切换时间、字幕均可在该脚本修改。

## 运行记录与复查

- Python 3.13.13，PyTorch 2.15.0+cpu，NumPy 2.5.5，OpenCV 4.11.0，Pillow 11.1.0，imageio-ffmpeg 0.8.2。模型使用 4 个 CPU 线程，推理尺寸 256 × 256。
- 先转到浮点 CIELAB，把 a*、b* 置为零，再转成 8 位中性图输入模型。模型输出的两通道色度上采样到 1280 × 720 后与输入明度合成。统计量均在网页视频压缩前，以 1280 × 720 原始像素计算。只为网页播放将三个视图缩至 1024 × 576 并纵向拼在同一视频中，依次是灰度、预测和实拍，页面逐帧裁取对应区域。
- per-frame.csv 的 gray_CIE76、DDColor_CIE76 分别记录灰度图和预测图到同帧实拍原图的像素平均三通道欧氏距离。original_delta_ab、DDColor_delta_ab 为本帧与上帧相同坐标的 a*b* 距离均值，首帧这两列留空。每段有 75 组色差和 74 组帧间差异。该值混入了场景运动、压缩与亮度变换的影响，不能当作单独的闪烁评分。
- 对比基准是未经上色的中性帧和实拍原色，不代表与其他上色模型的比较。样本是演示用的六个人工挑选场景。本实验不复现 ImageNet 训练、FID 或用户调查。网页可开关的消融结果摘自论文表 2a。
- 方法动画使用每段首帧的真实中间张量。对融合前的点积结果取 sigmoid，再选择四张空间差异较大且低相关的响应图展示。色阶为绘制的伪彩色，红色表示高响应。像素特征图取逐位置通道均方根，并以第 1 和第 99 百分位拉伸亮度后做显示用的伽马变换。

## 动态结构图与数据

完成上述推理和打包后，在同一数据目录执行 `python -B ../experiment/trace.py`。代码复用首帧采样和预处理，使用前向钩子读取特征和注意力权重。DD_WEB 应与 pack.py 相同，指向包含 measurements.js 的网页根目录。若使用本仓库的平铺目录，可在 PowerShell 中执行 `$env:DD_WEB = (Resolve-Path ..).Path` 设置为 data 的上一级，或指定实际的网站路径。

- 蓝色网格取编码器的末层和像素解码器的四级特征，每个位置用通道均方根表示。五幅图实际边长分别为 8、16、32、64、256，显示时经区域平均压缩。
- 对于颜色解码器的九个块，提取 PyTorch MultiheadAttention 返回的八头平均交叉注意力。每个块从 100 个查询中选择与热图相同的四个编号。将每个查询的空间权重降采样为 8 × 8，开平方后逐图缩放至 0–255。颜色深浅只可在单张图内比较。融合处的热图来自另一项运算，即最终颜色嵌入与像素特征的点积。
- 导出的 trace-data.js 以十六进制字节串储存网格值，包含六个场景、30 张特征图和 216 张注意力缩略图。场景标签、运动箭头、叠层厚度与颜色嵌入的彩色方格为结构示意。演示节奏不反映各阶段的实际耗时。

## 参考

- [Kang et al. DDColor，ICCV 2023](https://arxiv.org/abs/2212.11613)
- [作者代码](https://github.com/piddnad/DDColor) 的推理模块位于 upstream/ddcolor，保留 Apache 2.0 许可证。对 model.py 调整了包内导入，对 pipeline.py 增加了仅加载权重的选项，去掉两个当前推理结构不使用的分类头参数后严格检查其余键。推理、统计、可视化与视频合成脚本位于上层。
