import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import {ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {ImplementMethods} from "../../../src/rules/implement_methods";
import {runProgram} from "./_syntax_utils";

const abap = (additions: string) => `REPORT zfoo.
INTERFACE lif.
  DATA n TYPE i.
  DATA final TYPE i.
  DATA abstract TYPE i.
  CONSTANTS k TYPE i VALUE 1.
  METHODS m.
  METHODS m2.
  METHODS final_m.
  METHODS methods.
ENDINTERFACE.
INTERFACE lik.
  DATA n TYPE i.
  METHODS final.
  METHODS abstract.
  METHODS methods.
  METHODS data.
ENDINTERFACE.
CLASS lcl DEFINITION ABSTRACT.
  PUBLIC SECTION.
    CONSTANTS co TYPE i VALUE 2.
    CONSTANTS final TYPE i VALUE 2.
    CONSTANTS abstract TYPE i VALUE 2.
    INTERFACES ${additions}.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;

function parse(additions: string) {
  const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap(additions))).parse();
  return {reg, prog: reg.getFirstObject()! as ABAPObject};
}

/** the abstract and final methods of the INTERFACES statement in the class */
function methods(additions: string) {
  const info = parse(additions).prog.getMainABAPFile()!.getInfo().getClassDefinitionByName("lcl")!.interfaces[0];
  return {abstract: info.abstractMethods, final: info.finalMethods};
}

function references(additions: string, type: ReferenceType): string[] {
  const {reg, prog} = parse(additions);
  const ret: string[] = [];
  const visit = (node: ISpaghettiScopeNode) => {
    for (const r of node.getData().references) {
      if (r.referenceType === type) {
        ret.push(r.position.getName());
      }
    }
    node.getChildren().forEach(visit);
  };
  visit(new SyntaxLogic(reg, prog).run().spaghetti.getTop());
  return ret;
}

function permutations(list: string[]): string[] {
  if (list.length === 1) {
    return list;
  }
  return list.flatMap((first, i) => permutations(list.filter((_, j) => j !== i)).map(rest => first + " " + rest));
}

describe("syntax.ts, the order of the additions of INTERFACES", () => {
  const A = "ABSTRACT METHODS m";
  const F = "FINAL METHODS m2";
  const D = "DATA VALUES n = co";

  for (const list of [[A, F], [A, D], [F, D], [A, F, D]]) {
    for (const additions of permutations(list)) {
      it("lif " + additions, () => {
        expect(runProgram(abap("lif " + additions)).map(i => i.getMessage())).to.deep.equal([]);
        expect(methods("lif " + additions)).to.deep.equal({
          abstract: list.includes(A) ? ["M"] : [],
          final: list.includes(F) ? ["M2"] : [],
        });
        const values = list.includes(D);
        expect(references("lif " + additions, ReferenceType.DataWriteReference)).to.deep.equal(values ? ["n"] : []);
        expect(references("lif " + additions, ReferenceType.DataReadReference)).to.deep.equal(values ? ["co"] : []);
      });
    }
  }

  const names: [string, string[], string[]][] = [
    ["lif DATA VALUES n = 1 ABSTRACT METHODS m m2 FINAL METHODS methods final_m", ["M", "M2"], ["METHODS", "FINAL_M"]],
    ["lif FINAL METHODS methods m ABSTRACT METHODS m2", ["M2"], ["METHODS", "M"]],
    ["lif DATA VALUES n = final FINAL METHODS m", [], ["M"]],
    ["lif DATA VALUES n = abstract final = 1 abstract = final ABSTRACT METHODS m", ["M"], []],
    ["lik ABSTRACT METHODS final", ["FINAL"], []],
    ["lik ABSTRACT METHODS abstract methods", ["ABSTRACT", "METHODS"], []],
    ["lik FINAL METHODS methods abstract", [], ["METHODS", "ABSTRACT"]],
    ["lik FINAL METHODS final ABSTRACT METHODS abstract", ["ABSTRACT"], ["FINAL"]],
    ["lik ABSTRACT METHODS abstract FINAL METHODS final", ["ABSTRACT"], ["FINAL"]],
    ["lik ABSTRACT METHODS data DATA VALUES n = 1 FINAL METHODS methods", ["DATA"], ["METHODS"]],
  ];
  for (const [additions, abstract, final] of names) {
    it("names, " + additions, () => {
      expect(runProgram(abap(additions)).map(i => i.getMessage())).to.deep.equal([]);
      expect(methods(additions)).to.deep.equal({abstract, final});
    });
  }

  const method = (name: string) => `Method "${name}" not found in interface "lif"`;
  const errors: [string, string[]][] = [
    ["DATA VALUES n = 1 ABSTRACT METHODS nope", [method("nope")]],
    ["DATA VALUES n = 1 FINAL METHODS nope", [method("nope")]],
    ["DATA VALUES n = 1 ABSTRACT METHODS lif~m", [method("lif~m")]],
    ["FINAL METHODS nope ABSTRACT METHODS m", [method("nope")]],
    ["FINAL METHODS m ABSTRACT METHODS nope", [method("nope")]],
    ["FINAL METHODS m DATA VALUES n = 1 ABSTRACT METHODS nope", [method("nope")]],
    ["DATA VALUES nope = 1 ABSTRACT METHODS m", [`Attribute "nope" not found in interface "lif"`]],
    ["FINAL METHODS m DATA VALUES nope = 1 ABSTRACT METHODS m2", [`Attribute "nope" not found in interface "lif"`]],
    ["FINAL METHODS m DATA VALUES k = 1 ABSTRACT METHODS m2", [`DATA VALUES, "k" is a constant, it cannot get a value`]],
    ["DATA VALUES n = 1 n = 2 FINAL METHODS m", [`DATA VALUES, more than one value for "n"`]],
    ["ABSTRACT METHODS m ABSTRACT METHODS m2", [method("ABSTRACT")]],
    ["DATA VALUES n = 1 FINAL METHODS m FINAL METHODS m2", [method("FINAL")]],
    ["ABSTRACT METHODS m ALL METHODS FINAL", [method("ALL"), method("FINAL")]],
  ];
  for (const [additions, expected] of errors) {
    it("error, lif " + additions, () => {
      const found = runProgram(abap("lif " + additions)).map(i => i.getMessage());
      // only the first one, if there is more than one
      expect(found.slice(0, expected.length)).to.deep.equal(expected);
    });
  }

  it("error, the value is not known, in every order", () => {
    for (const additions of permutations([A, F, "DATA VALUES n = nope"])) {
      const issues = runProgram(abap("lif " + additions));
      expect(issues.length, additions).to.equal(1);
      expect(issues[0].getMessage(), additions).to.contain("nope");
    }
  });

  it("implement_methods, only the abstract methods can be left out", () => {
    for (const additions of permutations([A, "FINAL METHODS m2 final_m methods", D])) {
      const {reg, prog} = parse("lif " + additions);
      const found = new ImplementMethods().initialize(reg).run(prog).map(i => i.getMessage()).join("\n");
      expect(found, additions).to.contain(`"m2"`);
      expect(found, additions).to.not.contain(`"m"`);
    }
  });
});
