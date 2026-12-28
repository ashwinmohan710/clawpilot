// Runs the gripper controller at 100 Hz. With no servo attached, the jaws are simulated here.
//   in : /claw/command  std_msgs/String   "grip" | "release" | "reset"
//        /claw/altitude std_msgs/Float32  metres above ground, used by the release interlock
//   out: /claw/state    std_msgs/String   JSON at 50 Hz
#include <chrono>
#include <cstdio>
#include <string>

#include "claw.hpp"
#include "rclcpp/rclcpp.hpp"
#include "std_msgs/msg/float32.hpp"
#include "std_msgs/msg/string.hpp"

using std_msgs::msg::Float32;
using std_msgs::msg::String;

class ClawNode : public rclcpp::Node {
 public:
  ClawNode() : Node("claw") {
    state_pub_ = create_publisher<String>("/claw/state", 10);
    command_sub_ = create_subscription<String>("/claw/command", 10, [this](const String& msg) {
      bool accepted = true;
      if (msg.data == "grip") accepted = controller_.grip();
      else if (msg.data == "release") accepted = controller_.release(altitude_);
      else if (msg.data == "reset") controller_.reset();
      else accepted = false;
      RCLCPP_INFO(get_logger(), "%s %s", msg.data.c_str(), accepted ? "accepted" : "refused");
      if (!accepted) ++refused_;
    });
    altitude_sub_ = create_subscription<Float32>("/claw/altitude", 10, [this](const Float32& msg) { altitude_ = msg.data; });
    timer_ = create_wall_timer(std::chrono::milliseconds(10), [this] { tick(); });
  }

 private:
  void tick() {
    plant_.step(0.01, controller_.update(0.01, plant_.position));
    if (++ticks_ % 2) return;
    char json[256];
    std::snprintf(json, sizeof json,
                  "{\"state\":\"%s\",\"fault\":\"%s\",\"command\":%.3f,\"target\":%.3f,\"jaw\":%.3f,\"refused\":%d}",
                  claw::name(controller_.state()), claw::name(controller_.fault()), controller_.command(),
                  controller_.target(), plant_.position, refused_);
    String out;
    out.data = json;
    state_pub_->publish(out);
  }

  claw::Controller controller_;
  claw::Plant plant_;
  double altitude_ = 0;
  int ticks_ = 0, refused_ = 0;
  rclcpp::Publisher<String>::SharedPtr state_pub_;
  rclcpp::Subscription<String>::SharedPtr command_sub_;
  rclcpp::Subscription<Float32>::SharedPtr altitude_sub_;
  rclcpp::TimerBase::SharedPtr timer_;
};

int main(int argc, char** argv) {
  rclcpp::init(argc, argv);
  rclcpp::spin(std::make_shared<ClawNode>());
  rclcpp::shutdown();
}
