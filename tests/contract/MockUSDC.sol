// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
contract MockUSDC {
    mapping(address=>uint256) public balanceOf;
    mapping(address=>mapping(address=>uint256)) public allowance;
    mapping(address=>bool) public blacklisted;
    function mint(address to, uint256 v) external { balanceOf[to] += v; }
    function setBlacklist(address a, bool b) external { blacklisted[a] = b; }
    function approve(address s, uint256 v) external returns (bool) { allowance[msg.sender][s] = v; return true; }
    function transfer(address to, uint256 v) external returns (bool) { require(!blacklisted[to] && !blacklisted[msg.sender], "blacklisted"); require(balanceOf[msg.sender] >= v, "bal"); balanceOf[msg.sender] -= v; balanceOf[to] += v; return true; }
    function transferFrom(address f, address to, uint256 v) external returns (bool) {
        require(!blacklisted[f] && !blacklisted[to], "blacklisted");
        require(allowance[f][msg.sender] >= v, "allow"); require(balanceOf[f] >= v, "bal");
        allowance[f][msg.sender] -= v; balanceOf[f] -= v; balanceOf[to] += v; return true; }
}
