cd ~/little-forest-girl-trial/work
export BLENDER_USER_RESOURCES=~/little-forest-girl-trial/blender
nice blender -b out/girl.blend --python-exit-code 3 --python export_vrm.py -- out > out.vrm.log 2>&1; code=$?
grep -E "RADII|EXPORT|Error|error|File \"" out.vrm.log | tail -20
[ $code = 0 ] || tail -12 out.vrm.log
