import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRuleMetadata, RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";
import * as Statements from "../abap/2_statements/statements";
import * as Structures from "../abap/3_structures/structures";
import {StatementNode, StructureNode} from "../abap/nodes";
import {EditHelper} from "../edit_helper";

/** the loops whose body ends right before the end statement */
const LOOPS = [Structures.Loop, Structures.LoopAtScreen, Structures.LoopExtract,
  Structures.Do, Structures.While, Structures.Select, Structures.Provide];

/** the blocks a CONTINUE leaves to the statement after the end statement */
const BRANCHES = [Structures.If, Structures.ElseIf, Structures.Else, Structures.Case, Structures.When];

export class UnnecessaryContinueConf extends BasicRuleConfig {
}

export class UnnecessaryContinue extends ABAPRule {
  private conf = new UnnecessaryContinueConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "unnecessary_continue",
      title: "Unnecessary CONTINUE",
      shortDescription: `Finds a CONTINUE that is the last statement of a loop body`,
      extendedInformation: `A CONTINUE directly before ENDLOOP, ENDDO, ENDWHILE, ENDSELECT or ENDPROVIDE has nothing
left to skip. The same holds for a CONTINUE that ends a branch of an IF or CASE, when that IF or CASE
is the last statement of the loop body, also nested.

Not reported: a CONTINUE followed by another statement of the loop body, and a CONTINUE inside
TRY, CATCH, CLEANUP, AT ... ENDAT or any other block than IF and CASE.`,
      tags: [RuleTag.SingleFile, RuleTag.Quickfix],
      badExample: `LOOP AT lt_rows INTO DATA(ls_row).
  IF ls_row IS INITIAL.
    CONTINUE.
  ENDIF.
  WRITE ls_row.
  CONTINUE.
ENDLOOP.`,
      goodExample: `LOOP AT lt_rows INTO DATA(ls_row).
  IF ls_row IS INITIAL.
    CONTINUE.
  ENDIF.
  WRITE ls_row.
ENDLOOP.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: UnnecessaryContinueConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile) {
    const structure = file.getStructure();
    if (structure === undefined) {
      return [];
    }

    const issues: Issue[] = [];
    this.visit(file, structure, [], issues);
    return issues;
  }

  private visit(file: ABAPFile, node: StructureNode, parents: StructureNode[], issues: Issue[]) {
    const chain = [...parents, node];
    for (const child of node.getChildren()) {
      if (child instanceof StructureNode) {
        this.visit(file, child, chain, issues);
      } else if (child instanceof StatementNode
          && child.get() instanceof Statements.Continue
          && this.endsLoopBody(child, chain)) {
        const fix = EditHelper.deleteStatement(file, child);
        issues.push(Issue.atStatement(file, child, "Unnecessary CONTINUE, the last statement of the loop body",
                                      this.getMetadata().key, this.conf.severity, fix));
      }
    }
  }

  /** true if nothing runs between the statement and the end of the loop around it */
  private endsLoopBody(statement: StatementNode, parents: StructureNode[]): boolean {
    let current: StatementNode | StructureNode = statement;
    for (let i = parents.length - 1; i >= 0; i--) {
      const parent = parents[i];
      const type = parent.get();
      const children = parent.getChildren();
      if (type instanceof Structures.Normal || type instanceof Structures.Body) {
        if (children[children.length - 1] !== current) {
          return false;
        }
      } else if (BRANCHES.some(b => type instanceof b)) {
        // the end of a branch continues after ENDIF or ENDCASE
      } else if (LOOPS.some(l => type instanceof l)) {
        return children[children.length - 2] === current;
      } else {
        return false;
      }
      current = parent;
    }
    return false;
  }

}
