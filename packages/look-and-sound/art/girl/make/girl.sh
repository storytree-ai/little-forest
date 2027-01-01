set -e
cd ~/little-forest-girl-trial/work
export BLENDER_USER_RESOURCES=~/little-forest-girl-trial/blender
nice blender -b --python-exit-code 3 --python make_girl.py -- out > out.make.log 2>&1 || { grep -v "mpfb\.\|INFO" out.make.log | tail -20; exit 3; }
grep FACTS out.make.log
nice blender -b out/girl.blend --python-exit-code 3 --python look.py -- out --parts > out.look.log 2>&1 || { tail -20 out.look.log; exit 4; }
cd out && python3 ../sheet.py sheet.png look-front.png look-quarter.png look-side.png look-back.png look-game.png
