// What people type for a kind of instrument, and every tool on the page that it has to find: written from the list of tools, one by
// one (26 December 2026), and not from `usual` in the data. A tool stands in a line only if it is one: DynaPro Plate Reader III
// measures light scattering and is no 酶标仪. A new instrument gets into its line here as well.
export const HAS_TO_FIND = `
XRD, X-ray diffraction, X 射线, 衍射仪, X射线衍射 | smartlab d8 anton-paar-xrd aeris-minerals
plate reader, microplate reader, 酶标仪 | pherastar-fsx biotek-cytation-5-plate-reader clariostar-plus-plate-reader infinite-m1000-plate-reader absorbance-96-automate spectramax-id3-plate-reader clariostar-plate-reader absorbance-96-plate-reader infinite-f200-pro-plate-reader
potentiostat, electrochemical workstation, 恒电位仪, 电化学工作站, 电化学 | multistat-1470e chi1040c palmsens4 sp-300-electrochemical-workstation chi760e-bipotentiostat mpg2-potentiostat
HPLC, 液相色谱, 高效液相色谱 | 1260-infinity-ii azura-hplc-pumps
liquid handler, pipetting robot, 移液工作站, 移液机器人, 移液 | ot-2 daken-pipetting tecan-evo microlab-star-liquid-handler lynx-liquid-handling-system zinsser-liquid-handling-platform
liquid handler, 移液 | echo-650-acoustic-liquid-handler echo-acoustic-liquid-handler echo-655-liquid-handler
辰华, CH Instruments | chi1040c chi760e-bipotentiostat
robot arm, 机械臂, 机械手 | meca500 mg400 n9 svcr3190 cobotta gp7 ls10-b602s ur5e kuka-mobile xarm-robot-arms cr5-robot-arm c8-a901s-robot-arm ur10e-robot-arm magician-e6-robot-arm yumi-dual-arm-robot xarm-6-robot-arm franka-robot-arm pf400-robot-arm
mobile robot, 移动机器人 | kuka-mobile mir100-mobile-platform
SEM, 扫描电镜 | jsm-it700hr phenom-xl-g2-electron-microscope
TEM, 透射电镜 | talos-f200x neoarm
AFM, 原子力显微镜 | dimension-icon afm-5000
NMR, 核磁 | spinsolve-benchtop-nmr fourier-80-benchtop-nmr avance-iii-400-mhz-nmr
mass spectrometer, LC-MS, 质谱 | lcms-8060nx-mass-spectrometer
GC, 气相色谱 | 7890b-gc
UV-Vis, 紫外可见 | black-comet uv-2600i v-770 cary-7000
spectrometer, 光谱仪 | black-comet ihr320 uv-2600i emicon-mc isoplane-pixis stellarnet-slit avaspec-3648 qe-pro epl-375-fls980 reactir-15-infrared-spectrometer
syringe pump, 注射泵 | syrdos-2-syringe-pumps cetoni-syringe-pumps-and-rotary-valves
source meter, SMU, 源表 | keithley-2636b keithley-2450 keithley-2400
four-point probe, 四探针 | sp4-probe r50-4pp
battery tester, battery cycler, 电池测试仪, 充放电 | arbin-cycler bts-4008tn-battery-tester mpg2-potentiostat
camera, 相机 | blackfly-s pi-max-4 asi294mc orca-flash mech-eye-nano isoplane-pixis
laser, 激光器 | lpx-305f stingray cobolt-samba hrs015b thorlabs-pl-lasers epl-375-fls980
spin coater, 旋涂 | north-spin-coater public-spin-coater kw-4l
sputtering, 溅射 | pascal-sputtering sputtering-reactor ulvac-sputtering
balance, 天平 | quantos-qs30 quantos-automatic-dispenser-balance
bioreactor, 生物反应器 | ambr-250-bioreactors 48-bioreactor
PLC | s7-1500 nx102-9000-logic-controller
furnace, 马弗炉 | f48055-60
flow cytometer, 流式细胞仪 | guava-easycyte-14ht-flow-cytometer
ELN, electronic lab notebook, 电子实验记录 | elabftw benchling openbis
Bayesian optimization, 贝叶斯优化 | ax botorch baybe dragonfly gpyopt gryffin atlas edbo-plus phoenics scikit-optimize
`.trim().split('\n').map((line) => { const [queries, ids] = line.split(' | '); return { queries: queries.split(', '), ids: ids.split(' ') }; });

// And what a word must not bring up, because it is something else.
export const NOT_TO_FIND = [['酶标仪', 'dynapro-plate-reader-iii'], ['恒电位仪', 'arbin-cycler'], ['XRD', 'pilatus-300k-detector'], ['移液机器人', 'syrdos-2-syringe-pumps']];

// Papers of which only the abstract could be read (`read: "abstract"`). Take one out only after reading the whole paper.
export const ABSTRACT_ONLY = `
angello2022 song2025 hernandezdelvalle2026 sagmeister2026 freiesleben2026 zhang2025b deneault2021 chong2025 xu2025c soni2025 xu2025d brocklehurst2024 shibuta2026 chen2025b srinivasan2022
courtney2025 green2021 fong2021 zhang2024ws2 alghalayini2026 shimizu2020 leeman2024 ramirez2024 juelsholt2026 macemp2025 slattery2024 king2004 desai2013 passaro2025
`.trim().split(/\s+/);
