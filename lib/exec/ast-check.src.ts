/**
 * In-worker Python AST idiom checks.
 * Source of truth: lib/exec/ast-check.py — vitest asserts these stay in sync.
 */
export const AST_CHECK_SRC = `import ast
import json


class IdiomVisitor(ast.NodeVisitor):
    def __init__(self):
        self.findings = []

    def visit_Call(self, node):
        func = node.func
        # range(len(x))
        if isinstance(func, ast.Name) and func.id == "range" and node.args:
            inner = node.args[0]
            if isinstance(inner, ast.Call) and isinstance(inner.func, ast.Name) and inner.func.id == "len":
                self.findings.append(
                    "range(len(...)) — iterate the iterable directly, or use enumerate()"
                )
        # list.pop(0)
        if isinstance(func, ast.Attribute) and func.attr == "pop":
            for arg in node.args:
                if isinstance(arg, ast.Constant) and arg.value == 0:
                    self.findings.append(
                        "list.pop(0) is O(n) — use collections.deque.popleft()"
                    )
        self.generic_visit(node)

    def visit_FunctionDef(self, node):
        self._check_defaults(node.args)
        self.generic_visit(node)

    def visit_AsyncFunctionDef(self, node):
        self._check_defaults(node.args)
        self.generic_visit(node)

    def _check_defaults(self, args):
        for default in list(args.defaults) + [d for d in args.kw_defaults if d]:
            if isinstance(default, (ast.List, ast.Dict, ast.Set)):
                self.findings.append(
                    "mutable default argument — use None as default and initialize inside"
                )

    def visit_AugAssign(self, node):
        if isinstance(node.op, ast.Add) and isinstance(node.target, ast.Name):
            self.findings.append(
                "string += in a loop is O(n^2) — collect parts and ''.join()"
            )
        self.generic_visit(node)


def check(source: str):
    try:
        tree = ast.parse(source)
    except SyntaxError as exc:
        return json.dumps([f"SyntaxError: {exc.msg} (line {exc.lineno})"])
    visitor = IdiomVisitor()
    visitor.visit(tree)
    return json.dumps(sorted(set(visitor.findings)))


check(__src)
`;
