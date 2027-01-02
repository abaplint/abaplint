import * as Expressions from "../../2_statements/expressions";
import {StatementNode, ExpressionNode} from "../../nodes";
import {InlineData} from "../expressions/inline_data";
import {StringType, StructureType, IntegerType, TableType, TableKeyType, TableAccessType, ITableOptions} from "../../types/basic";
import {Source} from "../expressions/source";
import {Target} from "../expressions/target";
import {AbstractType} from "../../types/basic/_abstract_type";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput} from "../_syntax_input";

export class Find implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {

    for (const s of node.findDirectExpressions(Expressions.Source)) {
      Source.runSyntax(s, input);
    }

    const rfound = node.findExpressionAfterToken("RESULTS");
    if (rfound && rfound.get() instanceof Expressions.Target) {
      // the dictionary table types SUBMATCH_RESULT_TAB and MATCH_RESULT_TAB: standard tables with the default key
      const options: ITableOptions = {
        withHeader: false,
        keyType: TableKeyType.default,
        primaryKey: {name: "primary_key", type: TableAccessType.standard, isUnique: false, keyFields: []},
      };
      const sub = new StructureType([
        {name: "OFFSET", type: IntegerType.get()},
        {name: "LENGTH", type: IntegerType.get()}], "SUBMATCH_RESULT", "SUBMATCH_RESULT");
      const type = new StructureType([
        {name: "LINE", type: IntegerType.get()},
        {name: "OFFSET", type: IntegerType.get()},
        {name: "LENGTH", type: IntegerType.get()},
        {name: "SUBMATCHES", type: new TableType(sub, options, "SUBMATCH_RESULT_TAB")},
      ], "MATCH_RESULT", "MATCH_RESULT");
      // a table with ALL OCCURRENCES, a structure with FIRST OCCURRENCE and without either addition
      if (node.findDirectTokenByText("OCCURRENCES") === undefined) {
        this.inline(rfound, input, type);
      } else {
        this.inline(rfound, input, new TableType(type, options, "MATCH_RESULT_TAB"));
      }
    }

    const ofound = node.findExpressionsAfterToken("OFFSET");
    for (const o of ofound) {
      if (o.get() instanceof Expressions.Target) {
        this.inline(o, input, IntegerType.get());
      }
    }

    const lfound = node.findExpressionAfterToken("LINE");
    if (lfound && lfound.get() instanceof Expressions.Target) {
      this.inline(lfound, input, IntegerType.get());
    }

    const cfound = node.findExpressionAfterToken("COUNT");
    if (cfound && cfound.get() instanceof Expressions.Target) {
      this.inline(cfound, input, IntegerType.get());
    }

    // LENGTH also follows SECTION, where a Source comes after it
    const lnfound = node.findExpressionsAfterToken("LENGTH");
    for (const l of lnfound) {
      if (l.get() instanceof Expressions.Target) {
        this.inline(l, input, IntegerType.get());
      }
    }

    if (node.findDirectTokenByText("SUBMATCHES")) {
      for (const t of node.findDirectExpressions(Expressions.Target)) {
        if (t === rfound || t === lfound || t === cfound) {
          continue;
        } else if (ofound.indexOf(t) >= 0 || lnfound.indexOf(t) >= 0) {
          continue;
        }
        const inline = t?.findDirectExpression(Expressions.InlineData);
        if (inline) {
          InlineData.runSyntax(inline, input, StringType.get());
        } else {
          Target.runSyntax(t, input);
        }
      }
    }
  }

/////////////////////

  private inline(node: ExpressionNode, input: SyntaxInput, type: AbstractType): void {
    const inline = node.findDirectExpression(Expressions.InlineData);
    if (inline) {
      InlineData.runSyntax(inline, input, type);
    } else {
      Target.runSyntax(node, input);
    }
  }

}