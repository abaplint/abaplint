import {expect} from "chai";
import * as memfs from "memfs";
import {Registry, IRegistry, Config, Version, MemoryFile} from "@abaplint/core";
import {ApplyFixes, parseFixRules} from "../src/fixes";
import {PartialFS} from "../src/partial_fs";

async function applyFixes(reg: IRegistry, fs: PartialFS) {
  await new ApplyFixes().applyFixes(reg, fs, {quiet: true});
}

/** block_indentation contradicts the layout that line_break_multiple_parameters and align_parameters give */
function withoutBlockIndentation(): Config {
  const config = Config.getDefault().get();
  config.rules["block_indentation"] = false;
  return new Config(JSON.stringify(config));
}

describe("Apply fixes", () => {
  it("test 1", async () => {
    const file = new MemoryFile("zfoobar.prog.abap", "CREATE OBJECT lo_obj.");
    const reg = new Registry().addFile(file).parse();

    const jsonFiles: any = {};
    jsonFiles[file.getFilename()] = file.getRaw();
    const mockFS = memfs.createFsFromVolume(memfs.Volume.fromJSON(jsonFiles));

    await applyFixes(reg, mockFS);

    const result = mockFS.readFileSync("zfoobar.prog.abap").toString();
    expect(result).to.contain("NEW");
  });

  it("test 2, subsequent fix,", async () => {
    const file = new MemoryFile("zfoobar.prog.abap", "method( var1 = value1 var2 = value2 ).\n");
    const reg = new Registry(withoutBlockIndentation()).addFile(file).parse();

    const jsonFiles: any = {};
    jsonFiles[file.getFilename()] = file.getRaw();

    const input = memfs.createFsFromVolume(memfs.Volume.fromJSON(jsonFiles));
    await applyFixes(reg, input);

    const result = input.readFileSync("zfoobar.prog.abap").toString();
    expect(result).to.equal(`method( var1 = value1\n        var2 = value2 ).\n`);
  });

  it("test 3, overlapping fixes", async () => {
    const file = new MemoryFile("zfoobar.prog.abap", "DATA: foo, bar.\n");
    const reg = new Registry().addFile(file).parse();

    const jsonFiles: any = {};
    jsonFiles[file.getFilename()] = file.getRaw();

    const input = memfs.createFsFromVolume(memfs.Volume.fromJSON(jsonFiles));
    await applyFixes(reg, input);

    const result = input.readFileSync("zfoobar.prog.abap").toString();
    expect(result).to.equal(`\n`);
  });

  it.skip("test 4, more overlapping fixes", async () => {
    const abap = `FORM foo.
  DATA:
    lv_key              TYPE string,
    lv_branch           TYPE string,
    lv_selected_commit  TYPE string,
    lv_commit_short_sha TYPE string,
    lv_text             TYPE string,
    lv_class            TYPE string.

  IF 1 = 2.
    lv_key = |abc|.
  ENDIF.
  lv_branch = |abc|.
  lv_selected_commit = |abc|.
  lv_commit_short_sha = |abc|.
  lv_text = |abc|.
  lv_class = |abc|.
ENDFORM.`;
    const file = new MemoryFile("zfoobar.prog.abap", abap);
    const reg = new Registry().addFile(file).parse();

    const jsonFiles: any = {};
    jsonFiles[file.getFilename()] = file.getRaw();

    const input = memfs.createFsFromVolume(memfs.Volume.fromJSON(jsonFiles));
    await applyFixes(reg, input);

    const result = input.readFileSync("zfoobar.prog.abap").toString();
    expect(result).to.equal(`FORM foo.


  IF 1 = 2.
    DATA(lv_key) = |abc|.
  ENDIF.
  DATA(lv_branch) = |abc|.
  DATA(lv_selected_commit) = |abc|.
  DATA(lv_commit_short_sha) = |abc|.
  DATA(lv_text) = |abc|.
  DATA(lv_class) = |abc|.
ENDFORM.`);
  });

  it("must not fix excluded object", async () => {
    const file = new MemoryFile("zfoobar.prog.abap", "CREATE OBJECT lo_obj.");
    const reg = new Registry().addFile(file);

    const config = reg.getConfig().get();
    config.rules["use_new"].exclude = ["zfoobar"];
    reg.setConfig(new Config(JSON.stringify(config)));

    reg.parse();

    const jsonFiles: any = {};
    jsonFiles[file.getFilename()] = file.getRaw();
    const mockFS = memfs.createFsFromVolume(memfs.Volume.fromJSON(jsonFiles));

    await applyFixes(reg, mockFS);

    const result = mockFS.readFileSync("zfoobar.prog.abap").toString();
    expect(result).to.contain("CREATE OBJECT");
  });

  it("after fixing, there should be no syntax errors", async () => {
    const prog = new MemoryFile("zfoobar.prog.abap", "zcl_bar=>run( ).");
    const clas = new MemoryFile("zcl_bar.clas.abap", `
CLASS zcl_bar DEFINITION PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS run.
ENDCLASS.

CLASS zcl_bar IMPLEMENTATION.
  METHOD run.
    DATA lt_queue TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
    LOOP AT lt_queue ASSIGNING FIELD-SYMBOL(<ls_queue>).
    ENDLOOP.
  ENDMETHOD.
ENDCLASS.    `);
    const reg = new Registry().addFile(prog).addFile(clas);

    const config = reg.getConfig().get();
    config.syntax.version = Version.v702;
    reg.setConfig(new Config(JSON.stringify(config)));

    reg.parse();

    const jsonFiles: any = {};
    jsonFiles[prog.getFilename()] = prog.getRaw();
    const mockFS = memfs.createFsFromVolume(memfs.Volume.fromJSON(jsonFiles));

    await applyFixes(reg, mockFS);

    const syntax = reg.findIssues().filter(i => i.getKey() === "check_syntax");
    expect(syntax.length).to.equal(0);
  });

  it("after fixing, there should be no syntax errors, rm methods", async () => {
    const clas = new MemoryFile("zcl_bar.clas.abap", `
CLASS zcl_bar DEFINITION PUBLIC.
  PRIVATE SECTION.
    METHODS:
      bar
        IMPORTING foo TYPE i,
      run.
ENDCLASS.

CLASS zcl_bar IMPLEMENTATION.
  METHOD bar.
  ENDMETHOD.
  METHOD run.
  ENDMETHOD.
ENDCLASS.
`);
    const reg = new Registry().addFile(clas);

    const config = reg.getConfig().get();
    config.syntax.version = Version.v702;
    reg.setConfig(new Config(JSON.stringify(config)));

    reg.parse();

    const jsonFiles: any = {};
    jsonFiles[clas.getFilename()] = clas.getRaw();
    const mockFS = memfs.createFsFromVolume(memfs.Volume.fromJSON(jsonFiles));

    await applyFixes(reg, mockFS);
    const result = mockFS.readFileSync(clas.getFilename(), {encoding: "utf-8"});

    const expected = `
CLASS zcl_bar DEFINITION PUBLIC.
  PRIVATE SECTION.

ENDCLASS.

CLASS zcl_bar IMPLEMENTATION.



ENDCLASS.
`;

    expect(expected).to.equal(result);
  });

  it("only the rules asked for", async () => {
    const abap = "CREATE OBJECT lo_obj.\nmethod( var1 = value1 var2 = value2 ).\n";
    const file = new MemoryFile("zfoobar.prog.abap", abap);
    const reg = new Registry().addFile(file).parse();

    const jsonFiles: any = {};
    jsonFiles[file.getFilename()] = file.getRaw();
    const mockFS = memfs.createFsFromVolume(memfs.Volume.fromJSON(jsonFiles));

    await new ApplyFixes().applyFixes(reg, mockFS, {quiet: true, rules: ["use_new"]});

    const result = mockFS.readFileSync("zfoobar.prog.abap").toString();
    expect(result).to.equal("lo_obj = NEW #( ).\nmethod( var1 = value1 var2 = value2 ).\n");
  });

  it("only the rules asked for, the other rules still apply without the option", async () => {
    const abap = "CREATE OBJECT lo_obj.\nmethod( var1 = value1 var2 = value2 ).\n";
    const file = new MemoryFile("zfoobar.prog.abap", abap);
    const reg = new Registry(withoutBlockIndentation()).addFile(file).parse();

    const jsonFiles: any = {};
    jsonFiles[file.getFilename()] = file.getRaw();
    const mockFS = memfs.createFsFromVolume(memfs.Volume.fromJSON(jsonFiles));

    await applyFixes(reg, mockFS);

    const result = mockFS.readFileSync("zfoobar.prog.abap").toString();
    expect(result).to.equal("lo_obj = NEW #( ).\nmethod( var1 = value1\n        var2 = value2 ).\n");
  });

  it("only the rules asked for, nothing to fix leaves the file alone", async () => {
    const file = new MemoryFile("zfoobar.prog.abap", "CREATE OBJECT lo_obj.\n");
    const reg = new Registry().addFile(file).parse();

    const jsonFiles: any = {};
    jsonFiles[file.getFilename()] = file.getRaw();
    const mockFS = memfs.createFsFromVolume(memfs.Volume.fromJSON(jsonFiles));

    await new ApplyFixes().applyFixes(reg, mockFS, {quiet: true, rules: ["line_break_multiple_parameters"]});

    const result = mockFS.readFileSync("zfoobar.prog.abap").toString();
    expect(result).to.equal("CREATE OBJECT lo_obj.\n");
  });

});

describe("Apply fixes, --fix-rules", () => {
  it("comma separated, blanks ignored", () => {
    const keys = parseFixRules("use_new, line_break_multiple_parameters,", Config.getDefault());
    expect(keys).to.deep.equal(["use_new", "line_break_multiple_parameters"]);
  });

  it("no rule", () => {
    expect(() => parseFixRules(" , ", Config.getDefault())).to.throw("no rule specified");
  });

  it("not a rule", () => {
    expect(() => parseFixRules("use_new,use_newer", Config.getDefault())).to.throw("not a rule enabled in the configuration: use_newer");
  });

  it("a rule that is switched off", () => {
    const config = Config.getDefault().get();
    config.rules["use_new"] = false;
    expect(() => parseFixRules("use_new", new Config(JSON.stringify(config)))).to.throw("not a rule enabled in the configuration: use_new");
  });

});
