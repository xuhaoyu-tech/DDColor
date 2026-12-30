# DDColor · 黑白图像上色

**[打开交互项目页](https://xuhaoyu-tech.github.io/DDColor/)**　·　[原论文](https://arxiv.org/abs/2212.11613)　·　[作者代码](https://github.com/piddnad/DDColor)　·　[30 秒视频](media/DDColor-Showcase.mp4)

本项目是对 ICCV 2023 论文 *DDColor: Towards Photo-Realistic Image Colorization via Dual Decoders* 的独立课程解读。网页支持中英文，包含六段可拖动对比的视频、双解码器的中间特征可视化，以及逐帧测量结果。论文作者为 Xiaoyang Kang、Tao Yang、Wenqi Ouyang、Peiran Ren、Lingzhi Li 和 Xuansong Xie。

[![林间鹦鹉的模型上色画面](img/parrots-model.webp)](https://xuhaoyu-tech.github.io/DDColor/)

## 演示与实验

* 在「灰度与上色」模式下拖动分界线观察上色效果。切换到「实拍与上色」，就能看到模型推测的红蓝色羽毛与实拍原色之间的差别。
* 在「方法解析」中切换四个步骤，查看实际推理产生的像素特征和颜色查询响应。热图的颜色表示响应强度。
* 在「补充实验」中切换色差与帧间变化，点选一行即可回看对应片段。可切换的消融结果来自论文表 2a。

我们从六段实拍短片中以 15 fps 采样 450 帧，分别去色后用作者发布的 DDColor-Tiny 权重独立上色。和未上色的中性图相比，热气球、花朵两组到原片的平均 ΔE76 降低，其余四组升高。六组的相邻帧色度变化都高于原片。场景与镜头运动也会影响这一指标。这项小样本实验仅用于观察单图模型处理连续帧时的行为，未进行重新训练或时序平滑。

## 交互计算流程

点击页面顶部的「计算流程」或访问 [网络结构动画](https://xuhaoyu-tech.github.io/DDColor/#flow)。动画同时展示图像特征、颜色查询以及合并路径，可以拖动进度、逐层查看九次查询更新，或切换四个查询和六个示例。动画中的蓝色与紫色网格是首帧模型特征和注意力权重的缩略显示，时间轴按讲解节奏编排。

结构图由 `flow.js` 和 `flow.css` 绘制，输入为 `trace-data.js`。如需重新提取数据，在 `pack.py` 之后从数据目录运行 `python -B ../experiment/trace.py`。

## 本地查看与复现

下载仓库并解压，在浏览器打开根目录的 `index.html` 即可使用。网页与视频可以离线运行。论文、原作者仓库等外部链接需要网络。

| 文件 | 内容 |
| --- | --- |
| `index.html`、`main.css`、`main.js` | 静态页面、样式和交互 |
| `media/`、`img/` | 六段同步比较视频、30 秒合辑和特征可视化 |
| [逐帧 CSV](per-frame.csv)、`measurements.js` | 450 帧测量与聚合结果 |
| [实验说明](experiment/README.md) | 环境配置、预训练权重、素材与重建方法 |

比较视频把灰度输入、模型输出和原始帧按竖直方向打包在一起，网页按当前模式裁出同一时刻的两个画面。要独立播放完整演示，请使用 `media/DDColor-Showcase.mp4`。

## 来源

六段视频取自 [Mixkit](https://mixkit.co/license/)，详情见[素材表](experiment/sources.csv)。[推理模块与许可证](experiment/upstream/)来自作者的 DDColor 仓库，网页字体 Manrope 按 [SIL Open Font License](Manrope-OFL.txt) 使用。本仓库由课程项目独立维护。
