import * as LServer from "vscode-languageserver-types";
import {IRegistry} from "../_iregistry";
import {ABAPObject} from "../objects/_abap_object";
import {ITextDocumentPositionParams} from "./_interfaces";
import {LSPUtils} from "./_lsp_utils";
import {Identifier} from "../abap/4_file_information/_identifier";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ISpaghettiScopeNode} from "../abap/5_syntax/_spaghetti_scope";
import {LSPLookup} from "./_lookup";
import {ScopeType} from "../abap/5_syntax/_scope_type";
import {ReferenceType} from "../abap/5_syntax/_reference";
import * as Expressions from "../abap/2_statements/expressions";
import {ExpressionNode} from "../abap/nodes";
import {INode} from "../abap/nodes/_inode";
import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import {ABAPFile} from "../abap/abap_file";
import {MethodDefinition} from "../abap/types";

export class References {
  private readonly reg: IRegistry;

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  public references(pos: ITextDocumentPositionParams): LServer.Location[] {
    const file = LSPUtils.getABAPFile(this.reg, pos.textDocument.uri);
    if (file === undefined) {
      return [];
    }
    const obj = this.reg.getObject(file.getObjectType(), file.getObjectName());
    if (!(obj instanceof ABAPObject)) {
      return [];
    }

    const found = LSPUtils.findCursor(this.reg, pos);
    if (found?.identifier === undefined) {
      return [];
    }

    const lookup = LSPLookup.lookup(found, this.reg, obj);
    if (lookup?.definitionId === undefined || lookup?.scope === undefined) {
      return [];
    }

    const locs = this.search(lookup.definitionId, lookup.scope);
    return locs.map(LSPUtils.identiferToLocation);
  }

////////////////////////////////////////////

// todo, cleanup this mehtod, some of the method parameters are not used anymore?
  private search(identifier: Identifier, node: ISpaghettiScopeNode, exitAfterFound = false, removeDuplicates = true): Identifier[] {
    let ret: Identifier[] = [];

    // todo, this first assumes that the identifier is a variable?
    const stype = node.getIdentifier().stype;
    if (stype === ScopeType.Method || stype === ScopeType.FunctionModule || stype === ScopeType.Form) {
      ret = this.findReferences(node, identifier);
    }
    if (ret.length > 1 && exitAfterFound === true) {
      return ret;
    }

    const methodCalls: Identifier[] = [];
    for (const o of this.reg.getObjects()) {
      if (o instanceof ABAPObject) {
        if (this.reg.isDependency(o)) {
          continue; // do not search in dependencies
        }
        const top = new SyntaxLogic(this.reg, o).run().spaghetti.getTop();
        ret.push(...this.findReferences(top, identifier));
        methodCalls.push(...this.findMethodCalls(top, identifier));
      }
    }
    ret.push(...this.findNamedArguments(methodCalls, identifier));

    // remove duplicates, might be a changing(read and write) position
    if (removeDuplicates === true) {
      return this.removeDuplicates(ret);
    } else {
      return ret;
    }
  }

  private removeDuplicates(arr: Identifier[]): Identifier[] {
    const values: any = {};
    return arr.filter(item => {
      const val = item.getStart().getCol() + "_" + item.getStart().getRow() + "_" + item.getFilename();
      const exists = values[val];
      values[val] = true;
      return !exists;
    });
  }

  // positions of method references, where the method has the identifier as a parameter
  private findMethodCalls(node: ISpaghettiScopeNode, identifier: Identifier): Identifier[] {
    const ret: Identifier[] = [];

    for (const r of node.getData().references) {
      if (r.referenceType === ReferenceType.MethodReference
          && r.resolved instanceof MethodDefinition
          && r.resolved.getParameters().getAll().some(p => p.equals(identifier))) {
        ret.push(r.position);
      }
    }

    for (const c of node.getChildren()) {
      ret.push(...this.findMethodCalls(c, identifier));
    }

    return ret;
  }

  // named arguments in the method calls at the positions, eg. "iv_bar" in "foo( iv_bar = 2 )"
  private findNamedArguments(positions: Identifier[], identifier: Identifier): Identifier[] {
    const ret: Identifier[] = [];
    const name = identifier.getName().toUpperCase();

    for (const position of positions) {
      const file = this.findFile(position.getFilename());
      if (file === undefined) {
        continue;
      }
      for (const statement of file.getStatements()) {
        for (const call of statement.findAllExpressionsRecursive(Expressions.MethodCall)) {
          const methodName = call.findDirectExpression(Expressions.MethodName)?.getFirstToken();
          if (methodName === undefined || methodName.getStart().equals(position.getStart()) === false) {
            continue;
          }
          const names: AbstractToken[] = [];
          this.collectParameterNames(call, names);
          for (const token of names) {
            if (token.getStr().replace(/^!/, "").toUpperCase() === name) {
              ret.push(new Identifier(token, position.getFilename()));
            }
          }
        }
      }
    }

    return ret;
  }

  // the names of the parameters supplied in a call, not descending into the sources
  private collectParameterNames(node: INode, ret: AbstractToken[]): void {
    for (const c of node.getChildren()) {
      if (!(c instanceof ExpressionNode)) {
        continue;
      }
      if (c.get() instanceof Expressions.ParameterS || c.get() instanceof Expressions.ParameterT) {
        const nameNode = c.findDirectExpression(Expressions.ParameterName);
        if (nameNode) {
          ret.push(nameNode.getFirstToken());
        }
      } else if (c.get() instanceof Expressions.MethodCallParam
          || c.get() instanceof Expressions.MethodParameters
          || c.get() instanceof Expressions.ParameterListS
          || c.get() instanceof Expressions.ParameterListT) {
        this.collectParameterNames(c, ret);
      }
    }
  }

  private findFile(filename: string): ABAPFile | undefined {
    for (const o of this.reg.getObjects()) {
      if (o instanceof ABAPObject) {
        const file = o.getABAPFileByName(filename);
        if (file) {
          return file;
        }
      }
    }
    return undefined;
  }

  private findReferences(node: ISpaghettiScopeNode, identifier: Identifier): Identifier[] {
    const ret: Identifier[] = [];

    if (node.getIdentifier().stype !== ScopeType.BuiltIn) {
      const upper = identifier.getName().toUpperCase();

      // this is for finding the definitions
      const vars = node.getData().vars;
      const vid = vars[upper];
      if (vid?.equals(identifier)) {
        ret.push(vid);
      }

      // this is for finding the definitions
      const types = node.getData().types;
      const tid = types[upper];
      if (tid?.equals(identifier)) {
        ret.push(tid);
      }

      for (const r of node.getData().references) {
        if (r.resolved?.equals(identifier)) {
          ret.push(r.position);
        }
      }
    }

    for (const c of node.getChildren()) {
      ret.push(...this.findReferences(c, identifier));
    }

    return ret;
  }

}