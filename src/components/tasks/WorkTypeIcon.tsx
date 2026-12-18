import React from "react";
import {
  CreditCard,
  BarChart3,
  Star,
  Zap,
  Rocket,
  Pin,
  Briefcase,
  UserPlus,
  Users,
  MessageCircle,
  Lightbulb,
  HelpCircle,
} from "lucide-react";

interface WorkTypeIconProps {
  typeOfWork: string;
  className?: string;
}

export const WorkTypeIcon: React.FC<WorkTypeIconProps> = ({
  typeOfWork,
  className = "size-3.5 shrink-0",
}) => {
  switch (typeOfWork) {
    case "transaction":
      return <CreditCard className={className} strokeWidth={1.75} />;
    case "portfolioReview":
      return <BarChart3 className={className} strokeWidth={1.75} />;
    case "valueAddedServices":
      return <Star className={className} strokeWidth={1.75} />;
    case "productivity":
      return <Zap className={className} strokeWidth={1.75} />;
    case "newBusinessAdded":
      return <Rocket className={className} strokeWidth={1.75} />;
    case "newClientAddition":
      return <UserPlus className={className} strokeWidth={1.75} />;
    case "clientEngagement":
      return <Users className={className} strokeWidth={1.75} />;
    case "otherJobs":
      return <Pin className={className} strokeWidth={1.75} />;
    case "general":
    default:
      return <Briefcase className={className} strokeWidth={1.75} />;
  }
};

export const DiscussionTagIcon: React.FC<{ tagId: string; className?: string }> = ({
  tagId,
  className = "size-3 shrink-0",
}) => {
  switch (tagId) {
    case "announcement":
      return <Pin className={className} strokeWidth={1.75} />;
    case "discussion":
      return <Lightbulb className={className} strokeWidth={1.75} />;
    case "action_item":
      return <Zap className={className} strokeWidth={1.75} />;
    case "query":
      return <HelpCircle className={className} strokeWidth={1.75} />;
    case "general":
    default:
      return <MessageCircle className={className} strokeWidth={1.75} />;
  }
};
