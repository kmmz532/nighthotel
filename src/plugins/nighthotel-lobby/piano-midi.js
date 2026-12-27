// MIDI入力は metaroom の標準プラグイン（midiPlugin）へ移した。
// このファイルは旧import先を残すための薄い再exportで、ロビー本体は使わない。
// 鍵盤割り当て（pianoKeyboardNote）と発音管理（createPianoVoices）は
// pianoPlugin の内部に移り、入口exportには無い。
export { connectMidiInput, parseMidiMessage } from 'metaroom';
